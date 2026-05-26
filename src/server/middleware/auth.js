/**
 * ============================================
 * MIDDLEWARE DE AUTENTICACIÓN Y AUTORIZACIÓN
 * Easy Stock Control
 * ============================================
 */

/**
 * Middleware para verificar el rol del usuario
 * @param {string[]} rolesPermitidos - Array de roles que tienen acceso
 */
const verificarRol = (rolesPermitidos) => {
  return (req, res, next) => {
    const rolUsuario = req.headers['user-rol'];
    if (!rolesPermitidos.includes(rolUsuario)) {
      return res.status(403).json({
        success: false,
        error: 'Acceso denegado: Permisos insuficientes.'
      });
    }
    next();
  };
};

module.exports = {
  verificarRol
};
