<div align="center">

# Tecnológico Nacional De México
## Instituto Tecnológico de Tijuana
### Subdirección Académica · Departamento de Sistemas y Computación

---

**Materia:** Tópicos De Base De Datos (`IFF-1026`)  
**Grupo:** `IF7A`  
**Unidad y Tema:** Unidad 3. Sistema de multibases de datos  
**Proyecto Integrador:** Karta App — Plataforma Gastronómica B2B / B2C  

**Estudiante:**  
`Teista Garcia Cesar Gabriel` — `22211932`  

**Docente:**  
`Sanchez Luna Jonathan`

**Fecha de entrega:**  
`Salvar el semestre`

**Repositorio Git:**  
[https://github.com/MonkeyDev23/EvaluacionUnidad3_MultiBaseDeDatos](https://github.com/MonkeyDev23/EvaluacionUnidad3_MultiBaseDeDatos)

</div>

---

## Tabla de Contenidos

- [Parte I. Propuesta Teórica Aplicada a Karta App](#parte-i-propuesta-teórica-aplicada-a-karta-app)
  - [1. Descripción y necesidad](#1-descripción-y-necesidad)
  - [2. Características del sistema](#2-características-del-sistema)
  - [3. Arquitectura e integración](#3-arquitectura-e-integración)
  - [4. Consultas globales](#4-consultas-globales)
  - [5. Actualizaciones y fallos](#5-actualizaciones-y-fallos)
  - [6. Tecnología y viabilidad](#6-tecnología-y-viabilidad)
- [Parte II. Reporte Breve de la Práctica y Evidencias](#parte-ii-reporte-breve-de-la-práctica-y-evidencias)
  - [7. Preparación de las fuentes y esquemas SQL](#7-preparación-de-las-fuentes-y-esquemas-sql)
    - [7.1 Esquema Global de Referencia (`sql/SchemeGlobal_MySql.sql`)](#71-esquema-global-de-referencia-sqlschemeglobal_mysqlsql)
    - [7.2 Fuente Autónoma 1 — PostgreSQL (`sql/Fuente1_Postgree.sql`)](#72-fuente-autónoma-1--postgresql-sqlfuente1_postgreesql)
    - [7.3 Fuente Autónoma 2 — MariaDB/MySQL (`sql/Fuente2_MySql.sql`)](#73-fuente-autónoma-2--mariadbmysql-sqlfuente2_mysqlsql)
  - [8. Implementación de la integración (`integrator.ts`)](#8-implementación-de-la-integración-integratorts)
  - [9. Ejecución de la consulta global](#9-ejecución-de-la-consulta-global)
  - [10. Realización de una actualización y efectos](#10-realización-de-una-actualización-y-efectos)
  - [11. Comprobación de autonomía y comportamiento ante fallos](#11-comprobación-de-autonomía-y-comportamiento-ante-fallos)
  - [12. Instrucciones de reproducción y repositorio Git](#12-instrucciones-de-reproducción-y-repositorio-git)
  - [13. Tabla de responsabilidades](#13-tabla-de-responsabilidades)
- [Cierre](#cierre)
  - [Conclusiones técnicas](#conclusiones-técnicas)
  - [Referencias bibliográficas (APA 7)](#referencias-bibliográficas-apa-7)

---

# Parte I. Propuesta Teórica Aplicada a Karta App

> **Pregunta central de la unidad:** *¿Cómo aplicaría un sistema multibase de datos en nuestro proyecto de plataforma web Karta App?*  
> *(Desarrollo teórico técnico equivalente a 8–10 cuartillas en formato 12 pt / interlineado 1.5, aplicado íntegramente a Karta App con sustento en el material de la asignatura IFF-1026 y bibliografía especializada.)*

---

## 1. Descripción y necesidad

### 1.1 Propósito y contexto de Karta App

**Karta App** es una plataforma gastronómica B2B/B2C diseñada para conectar comensales con restaurantes establecidos y *food trucks* itinerantes. Desde el frente B2C, centraliza ubicación geográfica (`locations`), horarios de atención (`business_hours`), tipos de cocina (`cuisines`), etiquetas dietéticas (`dietary_tags`), categorías de menú (`menu_categories`), precios comerciales en pesos mexicanos (`MXN`) y estado de disponibilidad de cada platillo (`dishes`). Desde el frente B2B, permite a los propietarios (`users` con rol `owner`) gestionar sus perfiles comerciales, controlar el ciclo de publicación de sus establecimientos (`draft`, `pending_review`, `active`, `suspended`) y consultar analíticas de interacción (`analytics_events`).

Al inspeccionar el esquema original del proyecto ([`sql/SchemeGlobal_MySql.sql`](./sql/SchemeGlobal_MySql.sql)), se identifica un límite operativo clave: la plataforma modela con precisión el catálogo digital y la bandera editorial `dishes.is_available`, pero **no administra el inventario físico real** que cada restaurante mantiene en cocina y bodega. En la operación diaria, un platillo marcado como disponible en el menú digital cuyo insumo base ya se agotó en almacén deriva en pedidos rechazados, cancelaciones tardías y pérdida de confianza del usuario.

### 1.2 Justificación de bases independientes frente a una base centralizada

Intentar resolver esa brecha imponiendo una única base de datos centralizada —obligando a cada establecimiento afiliado a migrar su inventario físico a los servidores de Karta App— resulta inviable por cuatro motivos arquitectónicos y de negocio (Breitbart, Garcia-Molina & Silberschatz, 1992; Sheth & Larson, 1990):

1. **Preservación de sistemas operativos preexistentes (POS y almacén):** Los restaurantes ya operan gestores ligeros independientes (como MariaDB o MySQL sobre motor `InnoDB`) adaptados a su flujo de cajas, lotes y códigos internos (`SKU`). Exigir el reemplazo de su sistema de inventario bloquearía la adopción comercial de Karta App.
2. **Aislamiento ante fallos y continuidad local:** Un establecimiento debe poder registrar entradas de proveedores, salidas de cocina y mermas aunque pierda conexión hacia la nube de Karta App. De igual forma, Karta App debe continuar mostrando restaurantes, horarios y precios aun cuando el servidor de inventario de un negocio esté apagado o en mantenimiento.
3. **Gobernanza y compartición selectiva:** Costos de compra, proveedores y controles internos son información privada del comercio, mientras que el catálogo público y la moderación comercial pertenecen a Karta App. Un sistema multibase permite compartir únicamente los atributos pactados sin transferir la administración total de los datos.
4. **Integración lógica frente a consolidación física:** Consultar existencias en origen bajo demanda evita mantener copias replicadas que quedarían obsoletas en horas pico o duplicarían costos de sincronización.

### 1.3 Información administrada por cada fuente autónoma

Para demostrar la integración sin rehacer la plataforma completa, se extrajo el núcleo comercial del esquema global de referencia hacia una fuente autónoma y se integró con una segunda fuente independiente de inventario físico:

| Fuente Autónoma (SBDC) | Motor y Puerto | Base de Datos | Entidades Administradas | Autoridad y Reglas Locales |
| :--- | :--- | :--- | :--- | :--- |
| **Fuente 1: Catálogo Comercial** | PostgreSQL 19 (`:5432`) | `karta_catalogo` | `restaurants`, `dishes` | Autoridad sobre identidad comercial (`UUID`), estatus activo (`CHECK`), nombre visible del platillo, precio en MXN (`DECIMAL(10,2)`) y bandera editorial `is_available`. |
| **Fuente 2: Inventario Físico** | MariaDB / MySQL InnoDB (`:3306`) | `karta_inventario` | `InventarioProductos` | Autoridad sobre códigos logísticos (`sku UNIQUE`), descripción de bodega (`nombreProducto`), existencia en cajas (`stockCajas >= 0`) y factor de empaque (`piezasPorCaja > 0`). |

---

## 2. Características del sistema

De acuerdo con Özsu y Valduriez (1990) y Sheth y Larson (1990), un sistema multibase no debe describirse con una etiqueta genérica, sino mediante el análisis separado de su autonomía, heterogeneidad, distribución, interoperabilidad y grado de integración.

### 2.1 Las cuatro dimensiones de autonomía

Cada Sistema de Base de Datos Componente (SBDC) conserva grados específicos de independencia tras integrarse con Karta App:

- **Autonomía de diseño:** Cada fuente define libremente su modelo lógico, convenciones y restricciones internas. PostgreSQL utiliza un esquema normalizado en dos tablas (`restaurants` 1:N `dishes`), nomenclatura en inglés *snake_case*, llaves `UUID` (`uuid-ossp`) y llaves foráneas `ON DELETE CASCADE`. MariaDB utiliza una tabla plana (`InventarioProductos`), nomenclatura en español *camelCase*, llave sustituta `INT AUTO_INCREMENT`, clave candidata `sku` y almacenamiento por cajas bajo `InnoDB`.
- **Autonomía de comunicación:** Cada motor decide qué conexiones acepta, mediante qué protocolo y con qué credenciales. PostgreSQL atiende en el puerto `5432` y MariaDB en el puerto `3306`. Si un restaurante detiene su servicio (`MyMacacoSQL`) o cierra el acceso en corte de turno, la capa integradora no puede forzar la conexión y debe respetar los tiempos límite configurados (`3000 ms`).
- **Autonomía de ejecución:** Cada gestor planifica, calendariza y ejecuta sus transacciones locales sin subordinarse a un planificador global externo. Las operaciones locales del POS en MariaDB operan con prioridad plena bajo el control de concurrencia de `InnoDB` y no exponen bloqueos distribuidos ni fase de preparación transaccional (`2PC`).
- **Autonomía de asociación:** Cada fuente decide si coopera con la federación, qué entidades expone (compartición selectiva) y cuándo se desvincula. En Karta App, un comercio puede exponer únicamente `InventarioProductos` y mantener platillos sin mapear en almacén (como *Espagueti Alfredo*) sin impedir que el catálogo comercial siga operando.

### 2.2 Dimensiones de heterogeneidad

Pese a que ambas fuentes son relacionales, Karta App presenta seis formas concretas de heterogeneidad que evidencian que compartir SQL no elimina los conflictos de integración:

- **Tecnológica:** Coexisten dos motores diferentes (PostgreSQL 19 y MariaDB/MySQL `InnoDB`), con protocolos de red y controladores distintos (`pg` frente a `mysql2/promise`).
- **Estructural:** El dominio comercial normaliza restaurantes y platillos en dos entidades (`restaurants` y `dishes`), mientras que el inventario concentra artículo y existencia en una sola tabla (`InventarioProductos`).
- **Sintáctica y de tipos:** Difieren el idioma y estilo de nombres (inglés *snake_case* vs. español *camelCase*), los marcadores de parámetros (`$1` vs. `?`), las llaves (`UUID` vs. `INT`/`VARCHAR(30)`) y la serialización hacia Node.js: el driver `pg` entrega `DECIMAL(10,2)` como cadena de texto (`string`) para no perder precisión, exigiendo conversión explícita (`parseFloat`).
- **De representación (unidades):** El menú digital y el comensal razonan en porciones o piezas individuales, mientras el almacén registra cajas cerradas (`stockCajas`) con un factor propio por artículo (`piezasPorCaja`: 5 piezas/caja en *Pizza Romana* y 15 piezas/caja en *Taco de Adobada*). Un factor fijo universal sería incorrecto.
- **Semántica:** Es la dimensión más crítica. El campo `is_available` en PostgreSQL representa una *decisión editorial de publicación*, mientras `stockCajas * piezasPorCaja` en MariaDB representa una *existencia física real*. Asimismo, el mismo producto recibe nombres distintos según el dominio (*Pizza Romana* en catálogo vs. *Base Pizza Romana* en almacén).
- **Operativa:** Difieren los niveles de aislamiento por defecto (*Read Committed* en PostgreSQL frente a *Repeatable Read* en `InnoDB`), las políticas de bloqueo y los formatos de error de red.

### 2.3 Distribución, interoperabilidad y clasificación (Sheth y Larson)

Respecto a la **distribución**, la separación física en ciudades o servidores remotos no define por sí sola el carácter multibase (Sheth & Larson, 1990). En producción, PostgreSQL correrá en la nube de Karta y MariaDB en la infraestructura local de cada restaurante; en el entorno de validación local, ambos servicios corren en el mismo equipo como procesos completamente aislados (`postgresql-x64-19` y `MyMacacoSQL`), manteniendo autonomía real y posibilidad de fallo independiente.

En cuanto a **interoperabilidad**, abrir dos conexiones simultáneas solo prueba *interoperabilidad técnica* (comunicación TCP/IP). La *interoperabilidad semántica* se logra únicamente al traducir identificadores, homologar unidades y preservar el significado de los estados de ausencia.

Siguiendo la taxonomía de **Sheth y Larson (1990)**, Karta App se clasifica como un **Sistema de Bases de Datos Federado Débilmente Acoplado**:

| Dimensión | SGBD Distribuido Homogéneo | Federación Fuertemente Acoplada | Karta App (Federado Débilmente Acoplado) |
| :--- | :--- | :--- | :--- |
| **Origen** | Diseño descendente (*top-down*) de una sola base lógica fragmentada. | Integración ascendente con administración centralizada de esquemas federados. | Integración ascendente ligera sobre `karta_catalogo` y POS autónomos (`karta_inventario`). |
| **Autonomía** | Baja; nodos subordinados al control distribuido global. | Media-alta; sujeta a acuerdos estrictos de esquema federado. | Alta en las 4 dimensiones; cada servicio opera o cae independientemente. |
| **Visibilidad de fuentes** | Totalmente transparente para el usuario y el código. | Alta transparencia mediante vistas federadas administradas por el SGBD. | La capa integradora (`integrator.ts`) conoce las fuentes, dialectos y mapeos; el cliente final recibe una vista homogénea. |
| **Control transaccional** | ACID global diseñado de forma nativa. | Depende de adaptadores y coordinación compleja. | ACID estrictamente local; sin 2PC global; degradación y recuperación explícitas. |

Se descarta el enfoque distribuido homogéneo porque los comercios son entidades autónomas preexistentes, y se descarta la federación fuertemente acoplada porque mantener un SGBD federado central con contratos rígidos ante decenas de comercios independientes elevaría innecesariamente el costo operativo frente a una capa de integración ligera controlada en el backend.

---

## 3. Arquitectura e integración

### 3.1 Arquitectura funcional de Karta App

La arquitectura funcional separa las aplicaciones globales, la capa de integración multibase, los adaptadores específicos por gestor y las bases de datos componentes junto a sus aplicaciones locales (Pitoura, Bukhres & Elmagarmid, 1995; Sheth & Larson, 1990). Un principio central del diseño es que cada adaptador traduce protocolos, tipos y errores, pero **nunca aparenta capacidades** —como atomicidad global— que la fuente subyacente no ofrece.

```mermaid
flowchart TB
    APP["Plataforma Web y Movil Karta App (Consumidor B2C / B2B)"]

    subgraph CAPA["Capa de Integracion Multibase - Backend TypeScript / Node.js (integrator.ts)"]
        direction LR
        CAT["Catalogo y Mapeos\nMAPEO_ENTIDADES (UUID <-> SKU)\nReglas de unidades y precedencia"]
        PROC["Procesador Global de Consultas\nDescomposicion + Pushdown SQL\nConversion cajas -> piezas y hash join"]
        COORD["Coordinador y Resiliencia\nTimeouts 3000 ms y try/catch\nDegradacion controlada sin 2PC"]
    end

    ADPG["Adaptador PostgreSQL (pg / PgPool)\nTCP :5432 - parseFloat(price)"]
    ADMY["Adaptador MariaDB (mysql2/promise)\nTCP :3306 - Transaccion local InnoDB"]

    PG[("SBDC 1: PostgreSQL 19\nkarta_catalogo\nrestaurants, dishes\nServicio: postgresql-x64-19")]
    MY[("SBDC 2: MariaDB / InnoDB\nkarta_inventario\nInventarioProductos\nServicio: MyMacacoSQL")]

    LOCPG["Aplicacion Local\nPanel B2B / pgAdmin 4"]
    LOCMY["Aplicacion Local\nPOS Almacen / MySQL Workbench"]

    APP <--> CAPA
    CAT --> ADPG
    PROC --> ADPG
    PROC --> ADMY
    COORD --> ADMY
    ADPG --> PG
    ADMY --> MY
    LOCPG -.->|"Operaciones locales autonomas"| PG
    LOCMY -.->|"Operaciones locales autonomas"| MY
```

### 3.2 Arquitectura de Cinco Niveles

El modelo de referencia de cinco niveles de Sheth y Larson (1990) permite distinguir claramente dónde ocurre cada traducción y qué subconjunto de datos comparte cada fuente, sin requerir cinco repositorios físicos independientes:

```mermaid
flowchart BT
    N1["1. Esquema Local\nPostgreSQL (restaurants, dishes) | MariaDB (InventarioProductos)"]
    N2["2. Esquema Componente\nModelo comun en TypeScript: PgDishRow y MariaDbInventoryRow"]
    N3["3. Esquema de Exportacion\nPG: solo restaurants con status='active' | MariaDB: columnas autorizadas sin idItem"]
    N4["4. Esquema Federado\nIntegratedDishResult + MAPEO_ENTIDADES + conversion cajas a piezas"]
    N5["5. Esquema Externo\nVista B2C (menu y disponibilidad) | Vista B2B (alertas parciales y mapeo)"]

    N1 --> N2 --> N3 --> N4 --> N5
```

| Nivel de Esquema | Función Conceptual | Aplicación Concreta en Karta App |
| :--- | :--- | :--- |
| **1. Esquema Local** | Estructura nativa en el dialecto de cada SGBD. | `restaurants` y `dishes` en PostgreSQL (`UUID`, `DECIMAL(10,2)`); `InventarioProductos` en MariaDB (`INT AUTO_INCREMENT`, `InnoDB`). |
| **2. Esquema Componente** | Traducción a un modelo común de representación. | Interfaces TypeScript `PgDishRow` y `MariaDbInventoryRow` que normalizan tipos al recibir filas de los conectores. |
| **3. Esquema de Exportación** | Subconjunto autorizado que cada fuente comparte. | PostgreSQL exporta solo platillos de restaurantes con `status = 'active'`; MariaDB exporta `sku`, `nombreProducto`, `stockCajas` y `piezasPorCaja`. |
| **4. Esquema Federado** | Integración de exportaciones, mapeos y unidades. | Objeto integrado `IntegratedDishResult` mediante `MAPEO_ENTIDADES`, cálculo `stockCajas * piezasPorCaja` y estados explícitos `IntegracionEstado`. |
| **5. Esquema Externo** | Vista adaptada a cada aplicación o rol final. | Vista para comensales (catálogo, precio MXN y disponibilidad validada) diferenciada de la vista operativa B2B (estados `SIN_MAPEO_EN_ALMACEN` y `PARCIAL_FALLO_INVENTARIO`). |

### 3.3 Correspondencias, resolución de conflictos y responsabilidades

Integrar esquemas exige formalizar reglas explícitas y versionadas (Elmasri & Navathe, 1989):

- **Identidad entre fuentes (`UUID` ↔ `SKU`):** Las llaves locales solo tienen significado dentro de su componente. `MAPEO_ENTIDADES` enlaza de forma unívoca cada `pgDishId` con su `mariaDbSku` bajo un `conceptoGlobal` documentado (`aaaaaaaa-...` ↔ `SKU-TIJ-001`; `bbbbbbbb-...` ↔ `SKU-TIJ-002`). Ante ausencia de mapeo (*Espagueti Alfredo*, `cccccccc-...`), nunca se infiere equivalencia por similitud de nombre ni se asigna cero: se reporta `SIN_MAPEO_EN_ALMACEN`.
- **Sinónimos y precedencia de valores:** `dishes.name` (*Pizza Romana*) y `InventarioProductos.nombreProducto` (*Base Pizza Romana*) son sinónimos con distinta audiencia. PostgreSQL es la autoridad del nombre comercial visible en el atributo `platillo`.
- **Dominio, precisión y unidades:** `price` (`DECIMAL(10,2)` recibido como `string` desde `pg`) se convierte con `parseFloat()` a `precioMXN: number`. El inventario se homologa mediante la fórmula específica por artículo: `existenciaFisicaPiezas = stockCajas * piezasPorCaja`.
- **Evolución de esquemas:** Como no existen claves foráneas entre motores, cualquier cambio de nombre de columna, factor de empaque o SKU en las fuentes puede invalidar los mapeos; por ello, las correspondencias deben versionarse con pruebas de compatibilidad.

| Responsabilidad | Ámbito Principal |
| :--- | :--- |
| Almacenamiento, índices, restricciones internas y transacciones locales | Componentes locales (PostgreSQL y MariaDB) |
| Traducción de tipos, protocolos y errores de red | Adaptadores (`pg` y `mysql2/promise`) |
| Representación integrada, descomposición de consultas y degradación | Capa de integración (`integrator.ts`) |
| Mantenimiento de mapeos y resolución de discrepancias semánticas | Acuerdos de integración entre Karta App y comercios |

---

## 4. Consultas globales

### 4.1 Caso de estudio y procesamiento paso a paso

La consulta global de estudio implementada en `ejecutarConsultaGlobal()` responde a la solicitud: *«Obtener todos los platillos de restaurantes activos con su precio comercial en MXN, estado de publicación en la app y existencia física real expresada en piezas individuales, indicando explícitamente el estado de completitud»*.

```mermaid
sequenceDiagram
    participant Cli as Karta App / CLI
    participant Int as Capa Integracion (integrator.ts)
    participant PG as PostgreSQL (karta_catalogo)
    participant MY as MariaDB (karta_inventario)

    Cli->>Int: ejecutarConsultaGlobal()
    Int->>PG: SELECT d.id, r.name, d.name, d.price, d.is_available (JOIN + WHERE active)
    alt PostgreSQL responde
        PG-->>Int: Filas de platillos activos (PgDishRow[])
        Int->>MY: SELECT sku, nombreProducto, stockCajas, piezasPorCaja
        alt MariaDB responde
            MY-->>Int: Filas de inventario (MariaDbInventoryRow[])
            Int->>Int: Normalizar unidades (stockCajas * piezasPorCaja) y combinar con Map por MAPEO_ENTIDADES
            Int-->>Cli: IntegratedDishResult[] (COMPLETO / PARCIAL_SIN_CORRESPONDENCIA)
        else MariaDB no responde (timeout / caida)
            MY--xInt: Error de conexion
            Int->>Int: Activar degradacion controlada (sin falsos ceros)
            Int-->>Cli: IntegratedDishResult[] (NO_DISPONIBLE_FUENTE_CAIDA / PARCIAL_FALLO_INVENTARIO)
        end
    else PostgreSQL no responde (timeout / caida)
        PG--xInt: Error de conexion (ECONNREFUSED)
        Int-->>Cli: Error controlado de fuente principal (pgPool.end en finally)
    end
```

El procesamiento sigue cuatro fases técnicas (Silberschatz, Korth & Sudarshan, 2006):

1. **Validación semántica:** Comprueba que las entidades autorizadas existan, que las unidades de salida sean compatibles (piezas y MXN), que los mapeos estén disponibles y que la política de ausencia esté definida.
2. **Descomposición y optimización mediante *pushdown*:** En lugar de traer todas las tablas a Node.js, la subconsulta de PostgreSQL desplaza el filtrado (`WHERE r.status = 'active'`), la combinación interna (`JOIN restaurants r ON d.restaurant_id = r.id`) y la proyección selectiva de 5 columnas hacia el motor origen. Esta selectividad temprana reduce la cardinalidad intermedia, el tráfico de red y el uso de memoria aprovechando los índices locales de PostgreSQL.
3. **Normalización e indexación en memoria:** Las filas de MariaDB se transforman mediante `totalPiezas = stockCajas * piezasPorCaja` y se indexan en un `Map<string, number>` por `sku` con búsqueda *O(1)*, mientras los precios de PostgreSQL se convierten a valores numéricos.
4. **Combinación controlada sin multiplicación de registros:** Tomando el catálogo de PostgreSQL como conjunto de referencia (`LEFT OUTER JOIN` lógico), cada platillo se enlaza con `MAPEO_ENTIDADES` y busca su existencia en el mapa hash. Al ser `sku` único (`UNIQUE`) en MariaDB y existir relación 1:1 en `MAPEO_ENTIDADES`, se elimina el riesgo de producto cartesiano o duplicación de cantidades.

### 4.2 Corrección semántica, consistencia temporal y completitud

- **Corrección semántica:** Se separan estrictamente `publicadoEnApp` (booleano comercial) y `existenciaFisicaPiezas` (dato físico real), permitiendo detectar inconsistencias reales del negocio sin fusionar conceptos distintos.
- **Consistencia temporal:** Al consultar dos motores autónomos de manera independiente sin reloj lógico compartido ni instantáneas globales coordinadas, existe una ventana de milisegundos entre la lectura de PostgreSQL y la de MariaDB. Para navegación B2C es aceptable; para cierres contables se requerirían cortes de operación o ventanas de conciliación, recordando que registrar la hora local no genera una instantánea global.
- **Completitud y ausencia explícita:** Un dato faltante **jamás** se presenta como `0`. Karta App distingue tres estados disjuntos:
  - `0` numérico únicamente cuando MariaDB respondió completamente, existe mapeo válido y `stockCajas = 0`.
  - `'SIN_MAPEO_EN_ALMACEN'` (`'PARCIAL_SIN_CORRESPONDENCIA'`) cuando ambas fuentes respondieron pero el platillo no tiene correspondencia registrada.
  - `'NO_DISPONIBLE_FUENTE_CAIDA'` (`'PARCIAL_FALLO_INVENTARIO'`) cuando MariaDB no responde.

---

## 5. Actualizaciones y fallos

### 5.1 Actualizaciones locales frente a globales y sus efectos

En Karta App existen dos alcances de escritura. En la **actualización local** implementada (`actualizarStockLocalMariaDB(sku, nuevasCajas)`), la modificación afecta únicamente a la fuente responsable del inventario (`karta_inventario`) dentro de una transacción local ACID de `InnoDB` (`beginTransaction` → `UPDATE` → `commit` / `rollback`). Antes de escribir se verifican destino inequívoco, correspondencia válida, representación nativa (cajas) y restricciones locales (`stockCajas >= 0`). Como la consulta global lee directamente en origen, el nuevo stock se refleja de inmediato en la siguiente lectura integrada sin alterar PostgreSQL.

En cambio, una **actualización global** —por ejemplo, descontar la última caja en MariaDB y desactivar simultáneamente `is_available = FALSE` en PostgreSQL— exige dos subtransacciones en motores autónomos. Además, no toda vista integrada es actualizable: solicitar «fijar existencia en 7 piezas» para un artículo empacado en cajas de 5 carece de traducción exacta sin pérdida y debe rechazarse en lugar de redondearse silenciosamente.

### 5.2 Transacciones locales ACID vs. atomicidad global y exclusión de 2PC

PostgreSQL y MariaDB (`InnoDB`) garantizan propiedades ACID **solo dentro de sus propios límites**. Encadenar dos transacciones locales confirmadas **no otorga atomicidad global** (Breitbart et al., 1992). Si MariaDB confirma el cambio y falla la red antes de actualizar PostgreSQL, se produce un estado intermedio parcialmente aplicado. Asimismo, transacciones locales concurrentes del POS invisibles para Karta App pueden romper la *serializabilidad global* o generar interbloqueos entre componentes.

En Karta App **se descarta el protocolo de confirmación en dos fases (2PC / XA)** por cuatro razones técnicas:
1. **Vulneración de autonomía de ejecución:** Exige que el POS retenga bloqueos en estado `PREPARED` a órdenes de un coordinador externo.
2. **Naturaleza bloqueante:** Si el coordinador o la red caen tras la fase de preparación, el almacén del restaurante queda bloqueado impidiendo ventas presenciales.
3. **Capacidades reales no expuestas:** Los conectores ligeros y entornos POS comerciales raramente exponen transacciones preparadas XA.
4. **Insuficiencia frente al aislamiento:** 2PC coordina confirmación atómica, pero no garantiza aislamiento ni serializabilidad global por sí solo.

### 5.3 Estrategias de recuperación lógica y escenarios de fallo parcial

Sin 2PC, las garantías reales se diseñan explícitamente mediante tres pilares:
- **Idempotencia:** Cada solicitud de escritura global porta un identificador único (`operationId` UUID) guardado de forma durable en la misma transacción local, permitiendo consultar su estado antes de reintentar tras una pérdida de respuesta (ya que ausencia de respuesta no significa ausencia de efecto).
- **Compensación lógica:** Contrarresta efectos ya confirmados mediante una nueva operación trazable (no un `ROLLBACK`), respetando la realidad física: si el platillo ya se preparó, no debe inventarse devolución de stock, sino completar el registro pendiente.
- **Reconciliación periódica:** Detecta operaciones incompletas, consulta estados confirmados en ambas fuentes y aplica correcciones auditadas aceptando una ventana acotada de consistencia eventual.

| Escenario de Fallo Parcial | Efecto Observado | Tratamiento Controlado en Karta App |
| :--- | :--- | :--- |
| **MariaDB rechaza la escritura; PostgreSQL no se ejecutó** | Ninguna fuente cambió; estado íntegro. | Informar el rechazo local sin invocar a PostgreSQL. |
| **MariaDB confirmó stock; PostgreSQL falló al actualizar `is_available`** | Estado intermedio desfasado entre almacén y menú. | Guardar estado pendiente por `operationId` y reintentar idempotentemente en PostgreSQL hasta converger. |
| **Pérdida de respuesta tras enviar actualización a MariaDB** | Resultado incierto (pudo ejecutarse o rechazarse). | Consultar estado del `operationId` antes de reintentar para evitar descuentos duplicados. |
| **Caída de MariaDB durante consulta global** | Imposible verificar existencias físicas. | Degradación controlada devolviendo catálogo de PostgreSQL con `NO_DISPONIBLE_FUENTE_CAIDA`. |
| **Caída de PostgreSQL durante consulta global** | Sin catálogo maestro de restaurantes ni precios. | Fallo explícito y controlado tras timeout de `3000 ms`, cerrando pool en `finally`. |

---

## 6. Tecnología y viabilidad

### 6.1 Evaluación de alternativas y justificación

Evaluando los criterios de autonomía, actualidad operativa, consistencia, rendimiento y complejidad de mantenimiento (Azevedo et al., 2020):

- **Extensiones/motores federados nativos (`mysql_fdw` en PostgreSQL, `Spider`/`FederatedX` en MariaDB):** Acoplan la integración al motor de base de datos, requieren binarios restringidos en nubes gestionadas y suelen abortar la consulta SQL completa si una tabla remota cae, dificultando la degradación controlada por fila.
- **Herramientas ETL por lotes (Airflow, Airbyte, Talend):** Útiles para analítica histórica, pero introducen latencia de lote inaceptable para disponibilidad de menú en tiempo real y duplican datos privados del comercio.
- **Virtualización de datos (Trino, Denodo, Dremio):** Potentes para analítica masiva (OLAP), pero implican sobrecarga operativa desproporcionada para consultas transaccionales ligeras y escrituras controladas.
- **Capa de integración mediante servicios y conectores en backend (TypeScript/Node.js con `pg` y `mysql2/promise`) — Elegida:** Preserva estrictamente la autonomía de ambos SGBD sin extensiones invasivas, opera en tiempo real sobre las fuentes, versiona mapeos con tipado estático en Git y otorga control total sobre timeouts (`3000 ms`), degradación semántica y futura reconciliación asíncrona.

### 6.2 Tabla comparativa obligatoria de capacidades y limitaciones por fuente

| Fuente Autónoma | Lectura | Escritura | Transacciones Locales | Limitaciones Comprobadas |
| :--- | :--- | :--- | :--- | :--- |
| **PostgreSQL — Catálogo** (`karta_catalogo`, servicio `postgresql-x64-19`, conector `pg`) | Completa y selectiva sobre `restaurants` y `dishes`. Soporta *pushdown* nativo de filtro (`status = 'active'`), proyección y `JOIN` interno antes de transferir datos. | Autorizada para gestión B2B de catálogo, precios y bandera `is_available`. En la consulta global opera solo en lectura. | ACID completas bajo MVCC (aislamiento por defecto *Read Committed*), con `ON DELETE CASCADE` y restricciones `CHECK`. | • Sin 2PC/XA expuesto hacia el integrador.<br>• Fuente crítica maestra: si cae, la consulta global no puede completarse.<br>• `DECIMAL(10,2)` se serializa como texto y requiere conversión.<br>• Cambios locales de esquema pueden invalidar mapeos. |
| **MariaDB — Inventario** (`karta_inventario`, servicio `MyMacacoSQL`, conector `mysql2/promise`) | Selectiva sobre tabla exportada `InventarioProductos` (`sku`, `nombreProducto`, `stockCajas`, `piezasPorCaja`). | Autorizada mediante operación local controlada (`actualizarStockLocalMariaDB`) sobre `stockCajas` por `sku`. | ACID completas sobre motor `InnoDB` (`BEGIN`, `COMMIT`, `ROLLBACK`; aislamiento por defecto *Repeatable Read*). | • Sin 2PC/XA ni atomicidad global con PostgreSQL.<br>• Disponibilidad independiente: su caída requiere degradación controlada sin falsos ceros.<br>• Unidades en cajas exigen conversión por artículo.<br>• Sin llave foránea hacia los UUIDs de PostgreSQL (posibles platillos sin mapeo). |

---

# Parte II. Reporte Breve de la Práctica y Evidencias

## 7. Preparación de las fuentes y esquemas SQL

A continuación se documentan los tres scripts SQL ubicados en [`./sql`](./sql) junto con sus diagramas Entidad-Relación en Mermaid y las capturas de verificación en pgAdmin 4 y MySQL Workbench.

### 7.1 Esquema Global de Referencia (`sql/SchemeGlobal_MySql.sql`)

Este esquema constituye el diseño completo original de la plataforma Karta App (12 tablas repartidas en 6 módulos: catálogos, usuarios, negocios B2B, menú, relaciones M:N y analíticas). De su núcleo comercial (`restaurants` y `dishes`) se derivó la Fuente Autónoma 1, mientras que el inventario físico por cajas se modeló en la Fuente Autónoma 2 por pertenecer al ámbito operativo independiente de cada comercio.

#### Diagrama ER — Esquema Global de Referencia

```mermaid
erDiagram
    users {
        CHAR_36 id PK "UUID texto"
        VARCHAR full_name "VARCHAR(100) NOT NULL"
        VARCHAR email UK "VARCHAR(150) UNIQUE"
        TEXT password_hash
        VARCHAR role "explorer | owner | admin"
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    restaurants {
        CHAR_36 id PK "UUID texto"
        CHAR_36 owner_id FK "REFERENCES users(id)"
        VARCHAR name "VARCHAR(150) NOT NULL"
        TEXT description
        VARCHAR phone "VARCHAR(20)"
        VARCHAR email "VARCHAR(150)"
        DECIMAL rating "DECIMAL(2,1) 0..5"
        INT review_count
        VARCHAR status "draft | pending_review | active | suspended"
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    locations {
        INT id PK "AUTO_INCREMENT"
        CHAR_36 restaurant_id FK,UK "1:1 con restaurants"
        TEXT address_line
        VARCHAR neighborhood
        VARCHAR zip_code
        VARCHAR city
        VARCHAR state
        DECIMAL latitude "DECIMAL(10,8)"
        DECIMAL longitude "DECIMAL(11,8)"
    }

    business_hours {
        INT id PK "AUTO_INCREMENT"
        CHAR_36 restaurant_id FK
        INT day_of_week "0=Dom .. 6=Sab"
        TIME open_time
        TIME close_time
        BOOLEAN is_closed
    }

    menu_categories {
        INT id PK "AUTO_INCREMENT"
        CHAR_36 restaurant_id FK
        VARCHAR name "VARCHAR(100)"
        INT display_order
    }

    dishes {
        CHAR_36 id PK "UUID texto"
        INT category_id FK "REFERENCES menu_categories(id)"
        VARCHAR name "VARCHAR(150) NOT NULL"
        TEXT description
        DECIMAL price "DECIMAL(10,2) NOT NULL"
        VARCHAR currency "DEFAULT MXN"
        TEXT image_url
        BOOLEAN is_available "DEFAULT TRUE"
        TIMESTAMP created_at
    }

    cuisines {
        INT id PK "AUTO_INCREMENT"
        VARCHAR name UK "VARCHAR(50)"
        TEXT icon_url
    }

    dietary_tags {
        INT id PK "AUTO_INCREMENT"
        VARCHAR name UK "VARCHAR(50)"
    }

    restaurant_cuisines {
        CHAR_36 restaurant_id PK,FK
        INT cuisine_id PK,FK
    }

    dish_dietary_tags {
        CHAR_36 dish_id PK,FK
        INT tag_id PK,FK
    }

    user_favorites_places {
        CHAR_36 user_id PK,FK
        CHAR_36 restaurant_id PK,FK
        TIMESTAMP created_at
    }

    user_favorites_dishes {
        CHAR_36 user_id PK,FK
        CHAR_36 dish_id PK,FK
        TIMESTAMP created_at
    }

    analytics_events {
        BIGINT id PK "AUTO_INCREMENT"
        CHAR_36 restaurant_id FK
        CHAR_36 user_id FK "NULL si invitado"
        VARCHAR event_type "view_menu | click_navigation | save"
        TIMESTAMP created_at
    }

    users ||--o{ restaurants : "administra"
    restaurants ||--|| locations : "tiene ubicacion"
    restaurants ||--o{ business_hours : "define horarios"
    restaurants ||--o{ menu_categories : "organiza"
    menu_categories ||--o{ dishes : "contiene"
    restaurants ||--o{ restaurant_cuisines : "clasifica"
    cuisines ||--o{ restaurant_cuisines : "agrupa"
    dishes ||--o{ dish_dietary_tags : "etiqueta"
    dietary_tags ||--o{ dish_dietary_tags : "aplica"
    users ||--o{ user_favorites_places : "guarda lugar"
    restaurants ||--o{ user_favorites_places : "es favorito"
    users ||--o{ user_favorites_dishes : "guarda platillo"
    dishes ||--o{ user_favorites_dishes : "es favorito"
    restaurants ||--o{ analytics_events : "registra evento"
    users |o--o{ analytics_events : "genera evento"
```

#### Script SQL — `sql/SchemeGlobal_MySql.sql`

```sql
-- ==========================================================
-- SCRIPT DE BASE DE DATOS: KARTA APP (ESQUEMA GLOBAL DE REFERENCIA)
-- Archivo: sql/SchemeGlobal_MySql.sql
-- ==========================================================

-- 1. TABLAS DE CATÁLOGOS (PRE-CONFIGURADOS)
CREATE TABLE cuisines (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE, -- Ej: 'Mexicana', 'Italiana', 'Sushi'
    icon_url TEXT
) ENGINE=InnoDB;

CREATE TABLE dietary_tags (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE -- Ej: 'Vegano', 'Sin Gluten', 'Vegetariano'
) ENGINE=InnoDB;

-- 2. IDENTIDAD Y USUARIOS
CREATE TABLE users (
    id CHAR(36) PRIMARY KEY, -- Se usará UUID almacenado en formato de texto/char
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) DEFAULT 'explorer' CHECK (role IN ('explorer', 'owner', 'admin')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. MÓDULO B2B (NEGOCIOS)
CREATE TABLE restaurants (
    id CHAR(36) PRIMARY KEY,
    owner_id CHAR(36),
    name VARCHAR(150) NOT NULL,
    description TEXT,
    phone VARCHAR(20),
    email VARCHAR(150),
    rating DECIMAL(2,1) DEFAULT 0.0 CHECK (rating >= 0 AND rating <= 5),
    review_count INT DEFAULT 0,
    status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'active', 'suspended')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_restaurants_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE locations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    restaurant_id CHAR(36),
    address_line TEXT NOT NULL,
    neighborhood VARCHAR(100),
    zip_code VARCHAR(10),
    city VARCHAR(100),
    state VARCHAR(100),
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    UNIQUE KEY uk_restaurant_location (restaurant_id),
    CONSTRAINT fk_locations_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE business_hours (
    id INT AUTO_INCREMENT PRIMARY KEY,
    restaurant_id CHAR(36),
    day_of_week INT CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Domingo, 1=Lunes...
    open_time TIME NOT NULL,
    close_time TIME NOT NULL,
    is_closed BOOLEAN DEFAULT FALSE,
    UNIQUE KEY uk_restaurant_day (restaurant_id, day_of_week),
    CONSTRAINT fk_hours_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. MÓDULO DE MENÚ (LA CARTA)
CREATE TABLE menu_categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    restaurant_id CHAR(36),
    name VARCHAR(100) NOT NULL,
    display_order INT DEFAULT 0,
    CONSTRAINT fk_categories_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE dishes (
    id CHAR(36) PRIMARY KEY,
    category_id INT,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    price DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(5) DEFAULT 'MXN',
    image_url TEXT,
    is_available BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_dishes_category FOREIGN KEY (category_id) REFERENCES menu_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 5. RELACIONES MUCHOS A MUCHOS (M:N)
CREATE TABLE restaurant_cuisines (
    restaurant_id CHAR(36),
    cuisine_id INT,
    PRIMARY KEY (restaurant_id, cuisine_id),
    CONSTRAINT fk_rc_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
    CONSTRAINT fk_rc_cuisine FOREIGN KEY (cuisine_id) REFERENCES cuisines(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE dish_dietary_tags (
    dish_id CHAR(36),
    tag_id INT,
    PRIMARY KEY (dish_id, tag_id),
    CONSTRAINT fk_ddt_dish FOREIGN KEY (dish_id) REFERENCES dishes(id) ON DELETE CASCADE,
    CONSTRAINT fk_ddt_tag FOREIGN KEY (tag_id) REFERENCES dietary_tags(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. INTERACCIÓN Y ANALÍTICAS (B2C & B2B)
CREATE TABLE user_favorites_places (
    user_id CHAR(36),
    restaurant_id CHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, restaurant_id),
    CONSTRAINT fk_ufp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ufp_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE user_favorites_dishes (
    user_id CHAR(36),
    dish_id CHAR(36),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, dish_id),
    CONSTRAINT fk_ufd_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ufd_dish FOREIGN KEY (dish_id) REFERENCES dishes(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE analytics_events (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    restaurant_id CHAR(36),
    user_id CHAR(36), -- Null si es invitado
    event_type VARCHAR(50) NOT NULL, -- 'view_menu', 'click_navigation', 'save'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_analytics_restaurant FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE,
    CONSTRAINT fk_analytics_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 7. DATOS SEED (CATÁLOGOS INICIALES)
INSERT INTO cuisines (name) VALUES
('Tacos'), ('Hamburguesas'), ('Italiana'), ('Japonesa/Sushi'),
('Mexicana'), ('Vegana'), ('Mariscos'), ('Cafetería');

INSERT INTO dietary_tags (name) VALUES
('Vegetariano'), ('Vegano'), ('Sin Gluten'), ('Halal'), ('Keto');
```

---

### 7.2 Fuente Autónoma 1 — PostgreSQL (`sql/Fuente1_Postgree.sql`)

Desplegada en PostgreSQL 19 (puerto `5432`, servicio Windows `postgresql-x64-19`, base `karta_catalogo`). Contiene el núcleo comercial adaptado del esquema de referencia con llaves `UUID` nativas y los datos de prueba de *Karta Bistro Tijuana*.

#### Diagrama ER — Fuente Autónoma 1 (PostgreSQL)

```mermaid
erDiagram
    restaurants {
        UUID id PK "DEFAULT uuid_generate_v4()"
        VARCHAR name "VARCHAR(150) NOT NULL"
        VARCHAR status "CHECK draft | pending_review | active | suspended"
    }

    dishes {
        UUID id PK "DEFAULT uuid_generate_v4()"
        UUID restaurant_id FK "NOT NULL ON DELETE CASCADE"
        VARCHAR name "VARCHAR(150) NOT NULL"
        DECIMAL price "DECIMAL(10,2) CHECK price >= 0"
        BOOLEAN is_available "DEFAULT TRUE"
    }

    restaurants ||--o{ dishes : "oferta platillos"
```

#### Script SQL — `sql/Fuente1_Postgree.sql`

```sql
-- ============================================================================
-- FUENTE AUTÓNOMA 1: POSTGRESQL (NÚCLEO COMERCIAL Y CATÁLOGO KARTA APP)
-- Base de datos: karta_catalogo | Puerto: 5432
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE restaurants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    status VARCHAR(20) DEFAULT 'active'
        CHECK (status IN ('draft', 'pending_review', 'active', 'suspended'))
);

CREATE TABLE dishes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
    is_available BOOLEAN DEFAULT TRUE
);

INSERT INTO restaurants (id, name, status) VALUES
('11111111-1111-1111-1111-111111111111', 'Karta Bistro Tijuana', 'active');

INSERT INTO dishes (id, restaurant_id, name, price, is_available) VALUES
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Pizza Romana', 185.00, TRUE),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'Taco de Adobada', 45.00, TRUE),
('cccccccc-cccc-cccc-cccc-cccccccccccc', '11111111-1111-1111-1111-111111111111', 'Espagueti Alfredo', 160.00, FALSE);
```

![Preparación Fuente 1 PostgreSQL en pgAdmin 4](./Evidencia/Punto7_PrepararFuentes_Fuente1_Postgree.png)  
*Figura 1. Creación de `restaurants` y `dishes` en PostgreSQL 19 (`karta_catalogo`) y verificación de los tres platillos de prueba en pgAdmin 4.*

---

### 7.3 Fuente Autónoma 2 — MariaDB/MySQL (`sql/Fuente2_MySql.sql`)

Desplegada de manera independiente en MariaDB/MySQL con motor `InnoDB` (puerto `3306`, servicio Windows `MyMacacoSQL`, base `karta_inventario`). Modela el almacén del establecimiento usando claves enteras, `sku` único y almacenamiento por cajas. Se omite deliberadamente *Espagueti Alfredo* para comprobar el manejo de registros sin correspondencia.

#### Diagrama ER — Fuente Autónoma 2 (MariaDB/MySQL)

```mermaid
erDiagram
    InventarioProductos {
        INT idItem PK "AUTO_INCREMENT"
        VARCHAR sku UK "VARCHAR(30) NOT NULL UNIQUE"
        VARCHAR nombreProducto "VARCHAR(120) NOT NULL"
        INT stockCajas "CHECK stockCajas >= 0"
        INT piezasPorCaja "CHECK piezasPorCaja > 0"
    }
```

#### Script SQL — `sql/Fuente2_MySql.sql`

```sql
-- ============================================================================
-- FUENTE AUTÓNOMA 2: MARIADB / MYSQL (SISTEMA OPERATIVO DE ALMACÉN E INVENTARIO)
-- Base de datos: karta_inventario | Puerto: 3306 | Motor: InnoDB
-- ============================================================================

CREATE DATABASE IF NOT EXISTS karta_inventario
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE karta_inventario;

CREATE TABLE InventarioProductos (
    idItem INT AUTO_INCREMENT PRIMARY KEY,
    sku VARCHAR(30) NOT NULL UNIQUE,
    nombreProducto VARCHAR(120) NOT NULL,
    stockCajas INT NOT NULL CHECK (stockCajas >= 0),
    piezasPorCaja INT NOT NULL CHECK (piezasPorCaja > 0)
) ENGINE=InnoDB;

INSERT INTO InventarioProductos (sku, nombreProducto, stockCajas, piezasPorCaja) VALUES
('SKU-TIJ-001', 'Base Pizza Romana', 4, 5),     -- Equivale a 20 piezas individuales
('SKU-TIJ-002', 'Orden Taco Adobada', 2, 15);   -- Equivale a 30 piezas individuales
```

![Preparación Fuente 2 MariaDB/MySQL en MySQL Workbench](./Evidencia/Punto7_PrepararFuentes_Fuente1_MySql.png)  
*Figura 2. Creación de `InventarioProductos` en `karta_inventario` (motor `InnoDB`) e inserción de `SKU-TIJ-001` y `SKU-TIJ-002` en MySQL Workbench.*

---

## 8. Implementación de la integración (`integrator.ts`)

La capa integradora reside en [`integrator.ts`](./integrator.ts) sobre TypeScript y Node.js, empleando los conectores `pg` (`PgPool`, `connectionTimeoutMillis: 3000`) y `mysql2/promise` (`connectTimeout: 3000`). Define interfaces tipadas para el esquema componente (`PgDishRow`, `MariaDbInventoryRow`) y el esquema federado (`IntegratedDishResult`), junto con los tipos de completitud `ExistenciaEstado` e `IntegracionEstado`.

### Tabla de correspondencias explícitas (`MAPEO_ENTIDADES`)

| ID en PostgreSQL (`dishes.id`) | Nombre en Catálogo | SKU en MariaDB | Nombre en Almacén | Regla de Transformación |
| :--- | :--- | :--- | :--- | :--- |
| `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa` | Pizza Romana | `SKU-TIJ-001` | Base Pizza Romana | `stockCajas * piezasPorCaja` (× 5 piezas/caja) |
| `bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb` | Taco de Adobada | `SKU-TIJ-002` | Orden Taco Adobada | `stockCajas * piezasPorCaja` (× 15 piezas/caja) |
| `cccccccc-cccc-cccc-cccc-cccccccccccc` | Espagueti Alfredo | *Sin correspondencia* | *No registrado* | `SIN_MAPEO_EN_ALMACEN` (no enmascarar con `0`) |

---

## 9. Ejecución de la consulta global

Al ejecutar `pnpm tsx integrator.ts`, `ejecutarConsultaGlobal()` aplica *pushdown* en PostgreSQL (`WHERE r.status = 'active'`), consulta MariaDB, convierte cajas a piezas en un `Map<string, number>` y combina los resultados sobre el catálogo de referencia:

- **Pizza Romana:** `$185 MXN`, `publicadoEnApp: true`, `4 cajas × 5 = 20 piezas`, estado `COMPLETO`.
- **Taco de Adobada:** `$45 MXN`, `publicadoEnApp: true`, `2 cajas × 15 = 30 piezas`, estado `COMPLETO`.
- **Espagueti Alfredo:** `$160 MXN`, `publicadoEnApp: false`, `SIN_MAPEO_EN_ALMACEN`, estado `PARCIAL_SIN_CORRESPONDENCIA`.

![Resultado de consulta global inicial](./Evidencia/Punto9_ConsultaGlobal_AntigravityIDE.png)  
*Figura 3. Resultado integrado inicial en consola combinando PostgreSQL y MariaDB con conversión de unidades y tratamiento explícito de ausencia de mapeo.*

---

## 10. Realización de una actualización y efectos

Se ejecutó `actualizarStockLocalMariaDB('SKU-TIJ-001', 2)` dentro de una transacción local ACID explícita (`beginTransaction`, `UPDATE`, `commit` y `rollback` ante error), seguida de una nueva consulta global.

La confirmación local en MariaDB modifica `stockCajas` de `4` a `2` sin tocar PostgreSQL ni requerir 2PC, y la consulta integrada refleja de inmediato el cambio reduciendo *Pizza Romana* de **`20` a `10` piezas** (`2 × 5`). En caso de requerir cambios simultáneos en ambas fuentes, las inconsistencias parciales se controlarían mediante identificadores idempotentes de operación y reconciliación lógica como se fundamentó en la Sección 5.

![Actualización local en MariaDB y efecto en consulta global](./Evidencia/Punto10_Actualizacion_AntigravityIDE.png)  
*Figura 4. Confirmación de la transacción local en MariaDB (`SKU-TIJ-001 -> 2 cajas`) y actualización inmediata de `existenciaFisicaPiezas` a `10` en la consulta integrada.*

---

## 11. Comprobación de autonomía y comportamiento ante fallos

Se validaron **dos escenarios independientes** deteniendo cada servicio de Windows desde el Administrador de Tareas:

### Escenario 11A: Desconexión de la fuente secundaria (MariaDB — `MyMacacoSQL`)

Al detener `MyMacacoSQL`, PostgreSQL sigue respondiendo de forma autónoma con el catálogo completo. La capa integradora captura la excepción en `mysql2/promise`, emite la alerta `⚠️ [ALERTA DE INTEGRACIÓN]` y degrada la respuesta devolviendo `NO_DISPONIBLE_FUENTE_CAIDA` y `PARCIAL_FALLO_INVENTARIO` en lugar de falsos ceros (`0`) o información presentada como completa.

![Servicio MyMacacoSQL detenido](./Evidencia/Punto11_AutonomiaFallos_ServicioSqlDetenido.png)  
*Figura 5. Servicio `MyMacacoSQL` detenido en el Administrador de Tareas de Windows.*

![Degradación controlada ante caída de MariaDB](./Evidencia/Punto11_AutonomiaFallos_FalloConsultaGlobal_FuenteSecundaria.png)  
*Figura 6. Degradación controlada de la consulta global con MariaDB caída: PostgreSQL sigue operando y los platillos reportan `NO_DISPONIBLE_FUENTE_CAIDA`.*

### Escenario 11B: Desconexión de la fuente principal (PostgreSQL — `postgresql-x64-19`)

Al restablecer MariaDB y detener `postgresql-x64-19`, el bloque `try/catch` en `pgPool.query()` intercepta el rechazo en `127.0.0.1:5432` dentro del límite de 3 segundos, libera el pool en `finally` y emite un mensaje explícito indicando que sin la fuente maestra del catálogo no es posible completar la consulta global.

![Servicio postgresql-x64-19 detenido](./Evidencia/Punto11_AutonomiaFallos_ServicioPostgreeDetenido.png)  
*Figura 7. Servicio `postgresql-x64-19` detenido en el Administrador de Tareas de Windows.*

![Error controlado ante caída de PostgreSQL](./Evidencia/Punto11_AutonomiaFallos_FalloConsultaGlobal_FuentePrincipal.png)  
*Figura 8. Manejo explícito de excepción en `integrator.ts` cuando la fuente principal PostgreSQL no responde.*

---

## 12. Instrucciones de reproducción y repositorio Git

> 🔗 **Enlace al repositorio Git:** [https://github.com/MonkeyDev23/EvaluacionUnidad3_MultiBaseDeDatos](https://github.com/MonkeyDev23/EvaluacionUnidad3_MultiBaseDeDatos)

### Pasos para reproducir la práctica en Windows

1. **Prerrequisitos:** Node.js v20+, `pnpm`, PostgreSQL local en puerto `5432` y MariaDB/MySQL (`InnoDB`) local en puerto `3306`.
2. **Clonar e instalar dependencias:**
   ```powershell
   git clone https://github.com/MonkeyDev23/EvaluacionUnidad3_MultiBaseDeDatos.git
   cd EvaluacionUnidad3_MultiBaseDeDatos
   pnpm install
   ```
3. **Crear y poblar las fuentes independientes:**
   - En PostgreSQL, crear la base `karta_catalogo` y ejecutar [`sql/Fuente1_Postgree.sql`](./sql/Fuente1_Postgree.sql).
   - En MariaDB/MySQL, ejecutar [`sql/Fuente2_MySql.sql`](./sql/Fuente2_MySql.sql) (crea `karta_inventario` y carga los SKUs).
   - Verificar las credenciales de conexión en [`integrator.ts`](./integrator.ts) según tu entorno local.
4. **Ejecutar consulta global (Punto 9):**
   ```powershell
   pnpm tsx integrator.ts
   ```
5. **Probar actualización local (Punto 10):** Descomentar las líneas de `actualizarStockLocalMariaDB('SKU-TIJ-001', 2)` y la segunda llamada a `ejecutarConsultaGlobal()` en `main()` dentro de [`integrator.ts`](./integrator.ts) y ejecutar `pnpm tsx integrator.ts`.
6. **Probar autonomía y fallos (Punto 11):**
   - Detener el servicio de MariaDB (`MyMacacoSQL`) y ejecutar `pnpm tsx integrator.ts` para comprobar la degradación controlada (`NO_DISPONIBLE_FUENTE_CAIDA`).
   - Reiniciar MariaDB, detener PostgreSQL (`postgresql-x64-19`) y ejecutar `pnpm tsx integrator.ts` para comprobar el mensaje controlado de indisponibilidad de la fuente principal.

---

## 13. Tabla de responsabilidades

| Integrante | Número de Control | Rol Principal | Responsabilidades Asignadas |
| :--- | :--- | :--- | :--- |
| **Teista Garcia Cesar Gabriel** | `22211932` | Arquitecto de Integración y Desarrollo | Diseño de arquitectura multibase, configuración de PostgreSQL y MariaDB, desarrollo de `integrator.ts`, pruebas de consulta/actualización/fallos y documentación técnica. |

---

# Cierre

## Conclusiones técnicas

La propuesta teórica y la demostración experimental confirman que un **Sistema de Multibase de Datos Federado Débilmente Acoplado** es viable y técnicamente sólido para **Karta App**, siempre que sus garantías reales se declaren de manera explícita.

Se demostró que conectar dos motores no resuelve por sí mismo la integración: el reto verdadero consiste en respetar la autonomía de los comercios (diseño, comunicación, ejecución y asociación) mientras se gestionan formalmente los conflictos de identidad (`UUID` ↔ `SKU`), nombres, unidades (`stockCajas * piezasPorCaja`) y semántica (`is_available` vs. existencia física). Asimismo, las pruebas validaron la importancia del *pushdown* para reducir transferencia, el valor de las transacciones locales ACID en `InnoDB` sin simular atomicidad global mediante 2PC bloqueante, y la necesidad de degradación controlada que nunca oculte ausencias o caídas de red bajo falsos ceros.

## Referencias bibliográficas (APA 7)

- Azevedo, L. G., Soares, E. F. de S., Souza, R., & Moreno, M. F. (2020). Modern federated database systems: An overview. En *Proceedings of the 22nd International Conference on Enterprise Information Systems (ICEIS)* (pp. 276–283). SCITEPRESS. https://doi.org/10.5220/0009795402760283
- Batini, C., Lenzerini, M., & Navathe, S. B. (1986). A comparative analysis of methodologies for database schema integration. *ACM Computing Surveys*, 18(4), 323–364. https://doi.org/10.1145/27633.27634
- Breitbart, Y., Garcia-Molina, H., & Silberschatz, A. (1992). Overview of multidatabase transaction management. *The VLDB Journal*, 1(2), 181–239. https://doi.org/10.1007/BF01231700
- Elmasri, R., & Navathe, S. B. (2016). *Fundamentals of database systems* (7.ª ed.). Pearson.
- Garcia-Molina, H., & Salem, K. (1987). Sagas. En *Proceedings of the 1987 ACM SIGMOD International Conference on Management of Data* (pp. 249–259). ACM. https://doi.org/10.1145/38713.38742
- Gray, J., & Reuter, A. (1992). *Transaction processing: Concepts and techniques*. Morgan Kaufmann.
- Halevy, A. Y. (2001). Answering queries using views: A survey. *The VLDB Journal*, 10(4), 270–294. https://doi.org/10.1007/s007780100054
- Kim, W., & Seo, J. (1991). Classifying schematic and data heterogeneity in multidatabase systems. *Computer*, 24(12), 12–18. https://doi.org/10.1109/2.116884
- Kleppmann, M. (2017). *Designing data-intensive applications: The big ideas behind reliable, scalable, and maintainable systems*. O'Reilly Media.
- Litwin, W., Mark, L., & Roussopoulos, N. (1990). Interoperability of multiple autonomous databases. *ACM Computing Surveys*, 22(3), 267–293. https://doi.org/10.1145/96602.96608
- MariaDB Foundation. (2026). *MariaDB Server Documentation: InnoDB storage engine, ACID transactions and SQL reference*. https://mariadb.com/docs/server/
- Özsu, M. T., & Valduriez, P. (2020). *Principles of distributed database systems* (4.ª ed.). Springer. https://doi.org/10.1007/978-3-030-26253-2
- Pitoura, E., Bukhres, O., & Elmagarmid, A. (1995). Object orientation in multidatabase systems. *ACM Computing Surveys*, 27(2), 141–195. https://doi.org/10.1145/210376.210378
- PostgreSQL Global Development Group. (2026). *PostgreSQL Documentation: Concurrency control (MVCC), data types and uuid-ossp module*. https://www.postgresql.org/docs/
- Sheth, A. P., & Larson, J. A. (1990). Federated database systems for managing distributed, heterogeneous, and autonomous databases. *ACM Computing Surveys*, 22(3), 183–236. https://doi.org/10.1145/96602.96604
- Silberschatz, A., Korth, H. F., & Sudarshan, S. (2019). *Database system concepts* (7.ª ed.). McGraw-Hill Education.
- Tecnológico Nacional de México. (2016). *Tópicos de base de datos (IFF-1026). Programa de asignatura*. Dirección de Docencia e Innovación Educativa.