-- ============================================================================
-- FUENTE AUTÓNOMA 2: MARIADB / MYSQL (SISTEMA OPERATIVO DE ALMACÉN E INVENTARIO)
-- Base de datos: karta_inventario | Puerto: 3306 | Motor: InnoDB
-- Propósito: Controlar existencias físicas por lote/caja de forma independiente.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS karta_inventario
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE karta_inventario;

-- Tabla operativa de existencias físicas (esquema autónomo en español)
CREATE TABLE InventarioProductos (
    idItem INT AUTO_INCREMENT PRIMARY KEY,
    -- Clave candidata de negocio utilizada como puente en el catálogo de mapeo
    sku VARCHAR(30) NOT NULL UNIQUE,
    nombreProducto VARCHAR(120) NOT NULL,
    -- Heterogeneidad de representación: almacenamiento por cajas en lugar de piezas
    stockCajas INT NOT NULL CHECK (stockCajas >= 0),
    piezasPorCaja INT NOT NULL CHECK (piezasPorCaja > 0)
) ENGINE=InnoDB;

-- ============================================================================
-- DATOS DE PRUEBA (ENTORNO DE VALIDACIÓN)
-- ============================================================================

INSERT INTO InventarioProductos (sku, nombreProducto, stockCajas, piezasPorCaja) VALUES 
('SKU-TIJ-001', 'Base Pizza Romana', 4, 5),     -- Equivale a 20 piezas individuales
('SKU-TIJ-002', 'Orden Taco Adobada', 2, 15);   -- Equivale a 30 piezas individuales