import { Pool as PgPool } from 'pg';
import mysql, { type RowDataPacket } from 'mysql2/promise';

// Aqui definimos los tipos y las interfaces pa que typescript no se queje
// Basicamente son las formas en las que nos llegan los datos de postgres y mariadb,
// y como queremos juntarlos al final en un solo objeto

interface PgDishRow {
    id: string;
    restaurant_name: string;
    name: string;
    price: string; // postgres manda los campos numeric/decimal como texto, por eso es string y luego lo convertimos
    is_available: boolean;
}

interface MariaDbInventoryRow extends RowDataPacket {
    sku: string;
    nombreProducto: string;
    stockCajas: number;
    piezasPorCaja: number;
}

interface SchemaMapping {
    pgDishId: string;
    mariaDbSku: string;
    conceptoGlobal: string;
}

type ExistenciaEstado = number | 'NO_DISPONIBLE_FUENTE_CAIDA' | 'SIN_MAPEO_EN_ALMACEN';
type IntegracionEstado = 'COMPLETO' | 'PARCIAL_FALLO_INVENTARIO' | 'PARCIAL_SIN_CORRESPONDENCIA';

interface IntegratedDishResult {
    idGlobal: string;
    restaurante: string;
    platillo: string;
    precioMXN: number;
    publicadoEnApp: boolean;
    existenciaFisicaPiezas: ExistenciaEstado;
    estadoIntegracion: IntegracionEstado;
}

// Esta lista sirve como puente entre las dos bases de datos
// Como postgres usa UUIDs y mariadb usa SKUs, aqui le decimos cual platillo corresponde con cual producto del almacen

const MAPEO_ENTIDADES: SchemaMapping[] = [
    {
        pgDishId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        mariaDbSku: 'SKU-TIJ-001',
        conceptoGlobal: 'Platillo Pizza Romana',
    },
    {
        pgDishId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        mariaDbSku: 'SKU-TIJ-002',
        conceptoGlobal: 'Platillo Taco de Adobada',
    },
    // el espagueti alfredo (el de cccccccc...) lo dejamos fuera apropocito para evidencia de no haber relacion en inventario
];

// Configuracion de las conexiones a las dos bases de datos (cada una corre por su lado)
const pgPool = new PgPool({
    host: 'localhost',
    port: 5432,
    database: 'karta_catalogo',
    user: 'postgres',
    password: 'Macaco',
    connectionTimeoutMillis: 3000,
});

const mariaDbConfig = {
    host: 'localhost',
    port: 3306,
    database: 'karta_inventario',
    user: 'root',
    password: 'Macaco',
    connectTimeout: 3000,
};

// Funcion principal que junta la info de las dos bases de datos
// Primero trae los platillos de postgres y despues checa cuantos quedan en mariadb

async function ejecutarConsultaGlobal(): Promise<IntegratedDishResult[]> {
    console.log('\n--- EJECUTANDO CONSULTA GLOBAL MULTIBASE DE DATOS ---');

    // Primera consulta: sacamos los platillos de postgres, pero filtrando desde alla solo los restaurantes activos pa no traer basura de mas
    const pgQuery = `
    SELECT d.id, r.name AS restaurant_name, d.name, d.price, d.is_available
    FROM dishes d
    JOIN restaurants r ON d.restaurant_id = r.id
    WHERE r.status = 'active';
  `;
    let platillosCatalogo: PgDishRow[];
    try {
        const pgResult = await pgPool.query<PgDishRow>(pgQuery);
        platillosCatalogo = pgResult.rows;
    } catch (err) {
        const detalle =
            err instanceof AggregateError
                ? err.errors.map((e) => (e instanceof Error ? e.message : String(e))).join('; ')
                : err instanceof Error && err.message
                  ? err.message
                  : String(err);
        throw new Error(
            `❌ [ERROR DE CONEXIÓN - POSTGRESQL]: La fuente principal PostgreSQL (Catálogo) no responde. No es posible completar la consulta global. Detalle: ${detalle}`
        );
    }

    // Segunda consulta: vamos a mariadb por el stock. Lo metemos en un try/catch por si la base esta caida o apagada que no truene todo el programa
    const inventarioMap = new Map<string, number>();
    let mariaDbDisponible = true;

    try {
        const mariaConn = await mysql.createConnection(mariaDbConfig);
        const [rows] = await mariaConn.execute<MariaDbInventoryRow[]>(
            'SELECT sku, nombreProducto, stockCajas, piezasPorCaja FROM InventarioProductos;'
        );
        await mariaConn.end();

        // Como en almacen lo guardan por cajas y nosotros queremos piezas sueltas, aqui hacemos la multiplicacion pa emparejar las unidades
        for (const item of rows) {
            const totalPiezas = item.stockCajas * item.piezasPorCaja;
            inventarioMap.set(item.sku, totalPiezas);
        }
    } catch {
        mariaDbDisponible = false;
        console.warn(
            '⚠️ [ALERTA DE INTEGRACIÓN]: La fuente MariaDB (Inventario) no responde. Degradando respuesta de forma controlada...'
        );
    }

    // Ya con los dos lados listos, recorremos los platillos y les pegamos su existencia usando el mapeo de arriba
    const resultadoIntegrado: IntegratedDishResult[] = platillosCatalogo.map((platillo) => {
        const correspondencia = MAPEO_ENTIDADES.find((m) => m.pgDishId === platillo.id);

        // si mariadb no contesto, igual regresamos los platillos pero avisando que no se pudo checar el stock
        if (!mariaDbDisponible) {
            return {
                idGlobal: platillo.id,
                restaurante: platillo.restaurant_name,
                platillo: platillo.name,
                precioMXN: parseFloat(platillo.price),
                publicadoEnApp: platillo.is_available,
                existenciaFisicaPiezas: 'NO_DISPONIBLE_FUENTE_CAIDA',
                estadoIntegracion: 'PARCIAL_FALLO_INVENTARIO',
            };
        }

        // si el platillo no esta en nuestro catalogo de mapeo o no aparece su sku en el almacen
        if (!correspondencia || !inventarioMap.has(correspondencia.mariaDbSku)) {
            return {
                idGlobal: platillo.id,
                restaurante: platillo.restaurant_name,
                platillo: platillo.name,
                precioMXN: parseFloat(platillo.price),
                publicadoEnApp: platillo.is_available,
                existenciaFisicaPiezas: 'SIN_MAPEO_EN_ALMACEN',
                estadoIntegracion: 'PARCIAL_SIN_CORRESPONDENCIA',
            };
        }

        // caso chido donde si encontro todo completo en las dos bases
        return {
            idGlobal: platillo.id,
            restaurante: platillo.restaurant_name,
            platillo: platillo.name,
            precioMXN: parseFloat(platillo.price),
            publicadoEnApp: platillo.is_available,
            existenciaFisicaPiezas: inventarioMap.get(correspondencia.mariaDbSku)!,
            estadoIntegracion: 'COMPLETO',
        };
    });

    return resultadoIntegrado;
}

// Funcion para modificar el stock directamente en mariadb sin tocar nada de postgres

async function actualizarStockLocalMariaDB(sku: string, nuevasCajas: number): Promise<void> {
    console.log(`\n--- ACTUALIZANDO FUENTE AUTÓNOMA MARIADB (SKU: ${sku} -> ${nuevasCajas} cajas) ---`);
    const mariaConn = await mysql.createConnection(mariaDbConfig);
    await mariaConn.beginTransaction(); // abrimos transaccion por si algo sale mal poder hacer rollback y no dejar datos a medias
    try {
        await mariaConn.execute(
            'UPDATE InventarioProductos SET stockCajas = ? WHERE sku = ?;',
            [nuevasCajas, sku]
        );
        await mariaConn.commit();
        console.log('✅ Transacción local confirmada en MariaDB.');
    } catch (err) {
        await mariaConn.rollback();
        throw err;
    } finally {
        await mariaConn.end();
    }
}

// Aqui es donde se corre todo pa hacer las pruevas y sacar las capturas

async function main(): Promise<void> {
    try {
        // Primero corremos haci nomas la consulta global pa ver como salen los datos iniciales
        const inicial = await ejecutarConsultaGlobal();
        console.table(inicial);

        //await actualizarStockLocalMariaDB('SKU-TIJ-001', 2);
        //const postUpdate = await ejecutarConsultaGlobal();
        //console.log('\n--- RESULTADO INTEGRADO TRAS ACTUALIZACIÓN ---');
        //console.table(postUpdate);
    } finally {
        // cerramos el pool de postgres al final pa que no se quede colgado el script
        await pgPool.end();
    }
}

main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
});