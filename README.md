# Easy Stock Control — Sistema de Inventario y Trazabilidad de Lotes (FIFO)

[![CI](https://github.com/XorDu/Easy-Stock-Control/actions/workflows/ci.yml/badge.svg)](https://github.com/XorDu/Easy-Stock-Control/actions/workflows/ci.yml)

Sistema web full-stack desarrollado en **Node.js, Express y MySQL** para el control operativo y financiero de inventario en cantinas y comercios de alimentos, con gestión automática de lotes por método **FIFO (First-In, First-Out)** y alertas de vencimiento.

---

## ¿Qué hace este sistema?

Controla con precisión las entradas, salidas y caducidad de productos perecederos para reducir mermas y mantener trazabilidad completa:

1. **Trazabilidad por Lotes (FIFO)**  
   Cada entrada registra número de lote, proveedor, cantidad y fecha de vencimiento. Una restricción `UNIQUE` compuesta (`producto_id`, `numero_lote`) impide duplicados. Al registrar una salida o venta, el sistema descuenta primero los lotes más próximos a vencer y depura automáticamente los lotes agotados.
2. **Alertas de Vencimiento y Stock Bajo**  
   Identifica en tiempo real los lotes próximos a caducar y los productos por debajo del umbral mínimo.
3. **Control de Acceso Basado en Roles (RBAC)**  
   - **Super Admin**: Gestión de usuarios, catálogo de productos, entradas, salidas, inventarios y reportes completos.
   - **Admin**: Registro de entradas/salidas, consulta de inventario, vencimientos y reportes de ventas.
   - **Usuario Operativo (`us`)**: Registro de salidas y consulta de stock/vencimientos sin acceso a reportes financieros ni administración.
4. **Reportes Operativos**  
   Historial de entradas, salidas, mermas, consumo interno y valoración de inventario en tiempo real.

---

## Stack Tecnológico

| Capa | Tecnologías |
| :--- | :--- |
| **Backend** | Node.js, Express.js |
| **Base de Datos** | MySQL (integridad referencial, llaves foráneas e índices de lotes) |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript |

---

## Estructura del Proyecto

```text
.
├── server.js                   # Punto de entrada del servidor Express
├── init-db.js                  # Script de inicialización de base de datos
├── migrate_lote_id.js          # Migración de soporte para relación de lotes
├── src/
│   └── server/                 # Configuración MySQL, rutas, controladores y servicios
├── public/                     # Interfaz web (HTML, CSS, JS)
├── basededatosrelacional.txt   # Definición del modelo relacional SQL
└── SOLUCION_LOTES.md           # Notas técnicas sobre la lógica de deducción FIFO
```

---

## Instalación y Ejecución Local

1. Instalar dependencias:
```bash
npm install
```

2. Configurar variables de entorno en `.env` (no subir `.env` al repositorio):
```env
PORT=3000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=control_facil
```

3. Inicializar el esquema en MySQL y arrancar el servidor:
```bash
node init-db.js
node server.js
```

Abrir en el navegador: `http://localhost:3000`

---

## Pruebas Automatizadas

La suite en `tests/` utiliza el corredor nativo `node --test` para validar la lógica FIFO de descuento de lotes, clasificación de alertas de vencimiento y stock bajo, control de acceso RBAC y definición del esquema relacional:

```bash
npm test
```

---

## Despliegue con Docker y Nginx

El proyecto incluye `Dockerfile`, `docker-compose.yml` (Node.js + MySQL 8.0 + Nginx) y `deploy/nginx.conf`:

```bash
DB_PASSWORD="clave-segura-produccion" docker compose up -d --build
```

Nginx actúa como proxy inverso en el puerto `80` hacia el servidor Node.js.
