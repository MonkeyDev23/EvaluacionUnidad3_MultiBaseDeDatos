-- ============================================================================
-- FUENTE AUTÓNOMA 1: POSTGRESQL (NÚCLEO COMERCIAL Y CATÁLOGO KARTA APP)
-- Base de datos: karta_catalogo | Puerto: 5432
-- Propósito: Administrar perfiles de restaurantes y cartas digitales B2B/B2C.
-- ============================================================================

-- Habilita la extensión para generación de identificadores únicos universales (UUID v4)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Tabla maestra de establecimientos afiliados
CREATE TABLE restaurants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(150) NOT NULL,
    -- Control de ciclo de vida B2B; la capa integradora aplica pushdown sobre 'active'
    status VARCHAR(20) DEFAULT 'active' 
        CHECK (status IN ('draft', 'pending_review', 'active', 'suspended'))
);

-- Tabla de platillos ofertados por cada establecimiento
CREATE TABLE dishes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
    is_available BOOLEAN DEFAULT TRUE
);

-- ============================================================================
-- DATOS DE PRUEBA (ENTORNO DE VALIDACIÓN)
-- Nota: Se definen UUIDs determinísticos para demostrar el mapeo explícito
-- contra los códigos SKU del sistema autónomo de inventario en MariaDB.
-- ============================================================================

INSERT INTO restaurants (id, name, status) VALUES 
('11111111-1111-1111-1111-111111111111', 'Karta Bistro Tijuana', 'active');

INSERT INTO dishes (id, restaurant_id, name, price, is_available) VALUES 
-- Platillos con correspondencia activa en almacén
('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Pizza Romana', 185.00, TRUE),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'Taco de Adobada', 45.00, TRUE),
-- Platillo sin correspondencia en MariaDB (prueba de heterogeneidad y ausencia de mapeo)
('cccccccc-cccc-cccc-cccc-cccccccccccc', '11111111-1111-1111-1111-111111111111', 'Espagueti Alfredo', 160.00, FALSE);