# 🏪 Control Fácil - Sistema de Gestión de Inventario para Cantinas

¡Bienvenido a **Control Fácil**! Un sistema de gestión de inventario robusto, moderno y eficiente especialmente diseñado para cantinas y establecimientos de comida. Este proyecto cuenta con una arquitectura robusta de base de datos relacional y un sistema inteligente de control y deducción automática de lotes con alertas de vencimiento.

---

## 🎯 ¿Qué es Control Fácil?

**Control Fácil** es una solución integral y fácil de usar para el control de inventario físico y financiero de una cantina. Permite registrar entradas detalladas por lotes de proveedores, controlar fechas de vencimiento, registrar salidas (por ventas, mermas, consumo interno), y visualizar reportes detallados en tiempo real. 

El sistema implementa controles de integridad referencial a nivel de base de datos y un sistema de control de accesos basado en roles (RBAC) para garantizar la seguridad de la información.

---

## ✨ Características Principales

### 🔒 Control de Acceso y Seguridad (RBAC)
Acceso protegido con credenciales individuales y permisos restringidos según tres perfiles de usuario:
*   **Super Admin:** Acceso total e ilimitado. Puede gestionar usuarios (crear/eliminar), eliminar productos del catálogo, ver inventarios, entradas, salidas y reportes.
*   **Admin:** Gestión operativa completa. Puede registrar y ver entradas/salidas, visualizar inventarios y vencimientos, y ver reportes de ventas.
*   **Usuario (us):** Permisos operativos mínimos. Solo puede registrar salidas de productos y visualizar el inventario y vencimientos. No tiene acceso a reportes, historial de entradas ni gestión de usuarios.

### 📦 Gestión Inteligente de Lotes (Batch Tracking)
*   **Evita Duplicación:** Restricción `UNIQUE` compuesta en la base de datos (`producto_id` + `numero_lote`) para evitar ingresar el mismo lote dos veces para un mismo producto.
*   **Método FIFO (First-In, First-Out):** Visualización y ordenamiento de lotes por fecha de vencimiento y número de lote para priorizar la salida de productos más antiguos.
*   **Deducción Automática de Lotes:** Al registrar una salida (ej. venta de un producto), el sistema descuenta las unidades directamente de su lote específico.
    *   *Venta parcial:* Si se vende una parte del stock de un lote, se descuenta de ese lote y se actualiza el stock general del producto.
    *   *Venta total:* Si el lote se agota (stock llega a 0), el lote se **elimina automáticamente** del sistema para mantener limpia la base de datos y evitar que aparezca en futuras operaciones.

### ⚠️ Alertas de Vencimiento Automatizadas
*   Clasificación dinámica y visual de productos y lotes en tres estados críticos:
    1.  **Vencidos:** Productos cuya fecha de vencimiento es anterior a la fecha actual.
    2.  **Próximos a vencer:** Lotes que vencerán dentro de los próximos 30 días (con alertas visuales preventivas).
    3.  **En buen estado:** Lotes con más de 30 días de vida útil.

### 📊 Reportes en Tiempo Real
*   Dashboard interactivo con métricas clave (Total de productos en stock, Lotes activos, Productos con stock bajo).
*   Reporte dinámico de **Top 20 de productos más vendidos** (basado únicamente en salidas registradas bajo el motivo de 'venta').

---

## 🗂️ Estructura del Proyecto

El sistema está estructurado como una aplicación web modular en Node.js utilizando Express en el Backend y Vanilla HTML/CSS/JavaScript en el Frontend:

```text
Control-Facil/
├── .env.example              # Plantilla de configuración de variables de entorno
├── .gitignore                # Archivos omitidos en el control de versiones
├── init-db.js                # Script de inicialización de la base de datos relacional
├── migrate_lote_id.js        # Script de migración para la columna lote_id en salidas
├── package.json              # Definición del proyecto y dependencias
├── server.js                 # Servidor de producción monolítico y endpoints API
├── SOLUCION_LOTES.md         # Documentación de la lógica de descuento de lotes
├── basededatosrelacional.txt # Especificaciones técnicas de la estructura relacional
├── src/                      # Código fuente estructurado y modularizado
│   ├── public/               # Frontend de la aplicación modularizada
│   └── server/               # Lógica del servidor modularizado
│       ├── config/           # Configuración del servidor y DB
│       ├── middleware/       # Middlewares de seguridad y validación
│       ├── routes/           # Módulos de rutas Express por entidad
│       ├── services/         # Servicios de base de datos e inicialización
│       └── index.js          # Punto de entrada de la aplicación modular
└── public/                   # Frontend de la versión principal de producción
    ├── index.html            # Interfaz del panel principal
    ├── login.html            # Pantalla de autenticación
    ├── app.js                # Lógica e interacciones del frontend
    └── styles.css            # Estilos del dashboard e interfaz visual
```

---

## 🛢️ Estructura de la Base de Datos Relacional

El sistema utiliza **MySQL / MariaDB** con el motor **InnoDB** para soportar claves foráneas (`FOREIGN KEY`) y garantizar la integridad referencial. Si un producto es eliminado, todas sus entradas, salidas y lotes asociados se eliminarán automáticamente en cascada (`ON DELETE CASCADE`).

### Diagrama de Relaciones de Base de Datos

```text
    +-------------+         +------------------+         +-------------+
    |  productos  |         |      lotes       |         |   entradas  |
    +-------------+         +------------------+         +-------------+
    | id (PK)     |<------  | id (PK)          |<------  | id (PK)     |
    | nombre      |   FK    | producto_id (FK) |   FK    | producto_id |----> productos.id
    | stock       |         | numero_lote      |         | lote_id (FK)|----> lotes.id
    | unidad      |         | proveedor        |         | cantidad    |
    | ...         |         | fecha_vencimiento|         | fecha       |
    +-------------+         +------------------+         +-------------+
           |                         ^
           |                         |
           v                         |
    +------------------------------------------+
    |                 salidas                  |
    +------------------------------------------+
    | id (PK)                                  |
    | producto_id (FK) ------------------------+
    | lote_id (FK, Nullable) ------------------+
    | cantidad                                 |
    | motivo                                   |
    +------------------------------------------+
```

### Detalle de las Tablas principales

1.  **`productos`**: Almacena el catálogo de productos con el stock general acumulado.
2.  **`lotes`**: Tabla fundamental que asocia lotes a productos. Cuenta con un índice único compuesto:
    ```sql
    UNIQUE KEY unique_producto_lote (producto_id, numero_lote)
    ```
    Esto garantiza que el producto "Harina Pan" solo pueda registrar el lote "LOTE01" una sola vez.
3.  **`entradas`**: Registra cada abastecimiento del inventario, vinculando directamente la entrada a un producto y lote específico.
4.  **`salidas`**: Registra las deducciones del inventario. Opcionalmente vincula un `lote_id` para realizar descuentos automatizados en dicho lote.
5.  **`usuarios`**: Almacena los perfiles de usuario, contraseñas y roles (`super admin`, `admin`, `us`).

---

## 🚀 Instalación y Configuración Paso a Paso

### Prerrequisitos
1.  Tener instalado **Node.js** (versión 16 o superior recomendada).
2.  Tener instalado un servidor de base de datos MySQL (se recomienda usar **XAMPP**, **WampServer** o una base de datos MySQL local/remota estándar en el puerto `3306`).

### Paso 1: Clonar el Proyecto e Instalar Dependencias
Una vez tengas los archivos del proyecto, navega hasta el directorio raíz del mismo e instala las dependencias de Node.js:
```bash
npm install
```

### Paso 2: Configurar las Variables de Entorno
Copia el archivo `.env.example` en la raíz del proyecto y renombralo como `.env`:
```bash
cp .env.example .env
```
Abre el archivo `.env` en un editor de texto y configura tus credenciales de MySQL:
```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=            # Deja en blanco si estás usando XAMPP sin contraseña
DB_NAME=control_facil
PORT=3000
```

### Paso 3: Inicializar la Base de Datos Relacional
Para crear la base de datos `control_facil` junto con sus tablas relacionales, índices y usuarios por defecto, ejecuta el siguiente comando:
```bash
npm run init-db
```
*Si prefieres, también puedes iniciar el servidor y dirigirte a `http://localhost:3000/api/init-db` en tu navegador para realizar la inicialización de forma visual.*

### Paso 4: Iniciar el Servidor
Inicia la aplicación en modo desarrollo o producción:
```bash
# Iniciar en modo estándar
npm start

# Iniciar en modo desarrollo
npm run dev
```
El servidor se iniciará en: **[http://localhost:3000](http://localhost:3000)**

---

## 👥 Credenciales de Acceso por Defecto

El sistema se inicializa con tres cuentas de prueba para evaluar los diferentes niveles de permisos (RBAC):

| Rol | Nombre de Usuario | Contraseña | Nivel de Acceso |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `cantina` | `super1234` | Control total, gestión de usuarios, remoción de catálogo. |
| **Admin** | `kripineitor` | `kripi1234` | Control operativo de entradas y salidas, visualización de reportes. |
| **Usuario (us)** | `pepe` | `pepe1234` | Registro exclusivo de salidas e inventario general. |

---

## 🛠️ Documentación de la API REST

El Backend expone una API REST protegida mediante cabeceras de rol. Para consumir endpoints críticos desde el frontend o herramientas como Postman, se debe incluir la cabecera `user-rol` con el rol del usuario (ej: `user-rol: admin`).

### 📦 Endpoints de Productos
*   **`GET /api/productos`**
    *   *Descripción:* Obtiene todos los productos disponibles con stock mayor a cero (utilizado en selectores).
    *   *Permisos:* `us`, `admin`, `super admin`.
*   **`DELETE /api/productos/:id`**
    *   *Descripción:* Elimina un producto de catálogo de forma permanente. Solo se permite la eliminación si el producto no tiene salidas registradas (para proteger el historial).
    *   *Permisos:* `super admin`.

### 📥 Endpoints de Entradas
*   **`GET /api/entradas`**
    *   *Descripción:* Obtiene las últimas 20 entradas registradas con información del producto, lote, proveedor y fecha de vencimiento.
    *   *Permisos:* `admin`, `super admin`.
*   **`POST /api/entradas`**
    *   *Descripción:* Registra una nueva entrada de inventario. Si el producto o lote no existen, se crean automáticamente (respetando la restricción UNIQUE del lote).
    *   *Cuerpo del Request (JSON):*
        ```json
        {
          "producto": "Harina P.A.N",
          "cantidad": 50,
          "unidad": "unidades",
          "lote": "LOTE-2026-A",
          "proveedor": "Polar S.A.",
          "fecha": "2026-05-26",
          "vencimiento": "2027-05-26"
        }
        ```
    *   *Permisos:* `admin`, `super admin`.
*   **`DELETE /api/entradas/:id`**
    *   *Descripción:* Elimina un registro de entrada y descuenta la cantidad correspondiente del stock general del producto.
    *   *Permisos:* `admin`, `super admin`.

### 📤 Endpoints de Salidas
*   **`GET /api/salidas`**
    *   *Descripción:* Obtiene las últimas 20 salidas de inventario registradas en el sistema.
    *   *Permisos:* `us`, `admin`, `super admin`.
*   **`POST /api/salidas`**
    *   *Descripción:* Registra una salida de mercancía. Si se provee `lote_id`, deducirá la cantidad del stock de ese lote específico y eliminará el lote si su stock residual llega a 0.
    *   *Cuerpo del Request (JSON):*
        ```json
        {
          "producto_id": 1,
          "cantidad": 10,
          "motivo": "venta",
          "lote_id": 3
        }
        ```
    *   *Permisos:* `us`, `admin`, `super admin`.

### 🏷️ Endpoints de Lotes e Inventario
*   **`GET /api/lotes`**
    *   *Descripción:* Obtiene todos los lotes activos en el sistema (aquellos con stock calculado > 0).
    *   *Permisos:* `us`, `admin`, `super admin`.
*   **`GET /api/lotes/producto/:producto_id`**
    *   *Descripción:* Obtiene información y listado de todos los lotes activos asociados a un producto específico.
    *   *Permisos:* `us`, `admin`, `super admin`.
*   **`GET /api/lotes/verificar`**
    *   *Descripción:* Verifica la existencia de un número de lote en general o para un producto específico para prevenir errores antes del envío.
    *   *Parámetros de consulta (Query Params):* `?numero_lote=XYZ&producto_nombre=ABC`
    *   *Permisos:* `admin`, `super admin`.
*   **`GET /api/inventario`**
    *   *Descripción:* Obtiene un resumen completo del inventario disponible agrupado por producto e indicando la cantidad de lotes activos de cada uno.
    *   *Permisos:* `us`, `admin`, `super admin`.

### 🗓️ Endpoints de Vencimientos e Informes
*   **`GET /api/vencimientos`**
    *   *Descripción:* Retorna dos colecciones dinámicas de lotes: `vencidos` (lotes cuya fecha de vencimiento expiró) y `proximos` (lotes que expiran dentro de los próximos 30 días).
    *   *Permisos:* `us`, `admin`, `super admin`.
*   **`GET /api/resumen`**
    *   *Descripción:* Retorna conteos resumidos del inventario general para el panel principal (total de productos, total de lotes activos y productos con stock bajo).
    *   *Permisos:* `us`, `admin`, `super admin`.
*   **`GET /api/reporte/top-ventas`**
    *   *Descripción:* Retorna la lista ordenada de productos con mayor número de unidades vendidas basándose en las salidas registradas.
    *   *Permisos:* `admin`, `super admin`.

---

## 🛡️ Instrucciones de Seguridad para la Contraseña de Usuario
Al crear nuevos usuarios a través del panel de control con el rol de **Super Admin**, la contraseña del nuevo usuario debe cumplir rigurosamente con los siguientes requisitos mínimos de seguridad:
*   Mínimo **8 caracteres** de longitud.
*   Al menos **una letra mayúscula** (`A-Z`).
*   Al menos **un número** (`0-9`).

---

## 🔧 Solución de Problemas Comunes

### 1. Error: "La combinación de lote ya existe para este producto"
*   **Causa:** Intentaste ingresar una nueva entrada con el mismo número de lote para el mismo producto.
*   **Solución:** Los números de lote deben ser únicos para cada producto para garantizar la trazabilidad. Usa un número de lote diferente (ej: añadir un sufijo como `-v2` o usar la fecha) o verifica si estás duplicando una entrada ya registrada.

### 2. Error de conexión con MySQL en XAMPP
*   **Causa:** El puerto de MySQL no coincide o MySQL no se está ejecutando.
*   **Solución:**
    1.  Abre el panel de XAMPP y verifica que el módulo MySQL esté en verde.
    2.  Verifica que el puerto sea `3306`. Si configuraste XAMPP para usar otro puerto (ej: `3307`), actualiza la variable `DB_PORT` en tu archivo `.env`.

### 3. Los datos desaparecen al recargar la página
*   **Causa:** El servidor no se está conectando a MySQL y está respondiendo con errores, o no se ha inicializado la base de datos.
*   **Solución:** Ejecuta `npm run init-db` y verifica los logs de la consola al iniciar el servidor para asegurarte de que la conexión a la base de datos se realiza con éxito.

---

Desarrollado con ❤️ para optimizar la administración y el control de cantinas. ¡Gestiona tu inventario con total facilidad y seguridad! 🏪✨
