const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'gastosnap_secreto_udv_2026';

const DB_PATH = path.join(__dirname, 'gastosnap.sqlite');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

// Crear carpeta persistente de fotografías si no existe
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Middlewares globales (límite ampliado para recibir fotografías en Base64)
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

let db;

// Funciones auxiliares para SQLite
function guardarBD() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function consultarUno(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const fila = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  return fila;
}

function consultarTodos(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const filas = [];
  while (stmt.step()) {
    filas.push(stmt.getAsObject());
  }
  stmt.free();
  return filas;
}

// Middleware para proteger rutas con JWT
function verificarToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ mensaje: 'No autorizado. Token requerido.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decodificado = jwt.verify(token, JWT_SECRET);
    req.usuario = decodificado;
    next();
  } catch (error) {
    return res.status(401).json({ mensaje: 'Token inválido o expirado.' });
  }
}

// Ruta de verificación rápida (para probar conexión desde el celular)
app.get('/', (req, res) => {
  res.json({ estado: 'OK', mensaje: 'Backend de GastoSnap activo y conectado' });
});

// 1. POST /auth/registro
app.post('/auth/registro', (req, res) => {
  const { nombre, correo, password } = req.body;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!nombre || !nombre.trim() || !correo || !emailRegex.test(correo) || !password || password.length < 6) {
    return res.status(422).json({
      mensaje: 'Datos inválidos. Verifica nombre, formato de correo y contraseña (mínimo 6 caracteres).'
    });
  }

  const correoLimpio = correo.trim().toLowerCase();
  const nombreLimpio = nombre.trim();

  const existe = consultarUno('SELECT id FROM usuarios WHERE correo = ?', [correoLimpio]);
  if (existe) {
    return res.status(422).json({ mensaje: 'Este correo electrónico ya está registrado.' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  db.run('INSERT INTO usuarios (nombre, correo, password) VALUES (?, ?, ?)', [
    nombreLimpio,
    correoLimpio,
    passwordHash
  ]);
  const nuevoId = consultarUno('SELECT last_insert_rowid() AS id').id;
  guardarBD();

  const usuarioData = { id: nuevoId, nombre: nombreLimpio, correo: correoLimpio };
  const token = jwt.sign(usuarioData, JWT_SECRET, { expiresIn: '7d' });

  return res.status(201).json({
    mensaje: 'Usuario registrado exitosamente.',
    token,
    usuario: usuarioData
  });
});

// 2. POST /auth/login
app.post('/auth/login', (req, res) => {
  const { correo, password } = req.body;

  if (!correo || !password) {
    return res.status(422).json({ mensaje: 'Debes ingresar correo y contraseña.' });
  }

  const correoLimpio = correo.trim().toLowerCase();
  const usuario = consultarUno('SELECT * FROM usuarios WHERE correo = ?', [correoLimpio]);

  if (!usuario || !bcrypt.compareSync(password, usuario.password)) {
    return res.status(401).json({ mensaje: 'Correo o contraseña incorrectos.' });
  }

  const usuarioData = { id: usuario.id, nombre: usuario.nombre, correo: usuario.correo };
  const token = jwt.sign(usuarioData, JWT_SECRET, { expiresIn: '7d' });

  return res.status(200).json({
    mensaje: 'Inicio de sesión exitoso.',
    token,
    usuario: usuarioData
  });
});

// 3. POST /gastos (Protegido)
app.post('/gastos', verificarToken, (req, res) => {
  const { descripcion, monto, categoria, fecha, nota, fotoBase64 } = req.body;
  const categoriasValidas = ['Alimentación', 'Transporte', 'Servicios', 'Entretenimiento', 'Otros'];
  const montoNum = Number(monto);

  if (!descripcion || descripcion.trim().length < 3 || descripcion.trim().length > 50) {
    return res.status(422).json({ mensaje: 'La descripción debe tener entre 3 y 50 caracteres.' });
  }
  if (isNaN(montoNum) || montoNum <= 0) {
    return res.status(422).json({ mensaje: 'El monto debe ser mayor que 0.' });
  }
  if (!categoriasValidas.includes(categoria)) {
    return res.status(422).json({ mensaje: 'Categoría inválida.' });
  }
  if (!fecha) {
    return res.status(422).json({ mensaje: 'La fecha es obligatoria.' });
  }
  if (categoria === 'Otros' && (!nota || !nota.trim())) {
    return res.status(422).json({ mensaje: 'La nota es obligatoria cuando la categoría es Otros.' });
  }
  if (nota && nota.length > 150) {
    return res.status(422).json({ mensaje: 'La nota no puede exceder 150 caracteres.' });
  }
  if (montoNum >= 100 && !fotoBase64) {
    return res.status(422).json({ mensaje: 'La fotografía del recibo es obligatoria para montos mayores o iguales a Q100.00.' });
  }

  let rutaRelativaFoto = null;
  if (fotoBase64) {
    try {
      const base64Limpio = fotoBase64.replace(/^data:image\/\w+;base64,/, '');
      const nombreArchivo = `recibo_${req.usuario.id}_${Date.now()}.jpg`;
      const rutaCompleta = path.join(UPLOADS_DIR, nombreArchivo);
      fs.writeFileSync(rutaCompleta, Buffer.from(base64Limpio, 'base64'));
      rutaRelativaFoto = `/uploads/${nombreArchivo}`;
    } catch (err) {
      return res.status(422).json({ mensaje: 'Formato de imagen inválido.' });
    }
  }

  db.run(
    `INSERT INTO gastos (usuario_id, descripcion, monto, categoria, fecha, nota, foto)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      req.usuario.id,
      descripcion.trim(),
      Math.round(montoNum * 100) / 100,
      categoria,
      fecha,
      nota ? nota.trim() : null,
      rutaRelativaFoto
    ]
  );
  const nuevoId = consultarUno('SELECT last_insert_rowid() AS id').id;
  guardarBD();

  const gastoCreado = consultarUno('SELECT * FROM gastos WHERE id = ?', [nuevoId]);
  const baseUrl = `${req.protocol}://${req.get('host')}`;

  return res.status(201).json({
    ...gastoCreado,
    fotoUrl: gastoCreado.foto ? `${baseUrl}${gastoCreado.foto}` : null
  });
});

// 4. GET /gastos (Protegido - Solo del usuario autenticado)
app.get('/gastos', verificarToken, (req, res) => {
  const gastos = consultarTodos(
    'SELECT * FROM gastos WHERE usuario_id = ? ORDER BY fecha DESC, id DESC',
    [req.usuario.id]
  );

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const respuesta = gastos.map((g) => ({
    ...g,
    fotoUrl: g.foto ? `${baseUrl}${g.foto}` : null
  }));

  return res.status(200).json(respuesta);
});

// 5. DELETE /gastos/:id (Protegido - Solo si pertenece al usuario)
app.delete('/gastos/:id', verificarToken, (req, res) => {
  const gastoId = Number(req.params.id);
  const gasto = consultarUno('SELECT * FROM gastos WHERE id = ?', [gastoId]);

  if (!gasto) {
    return res.status(404).json({ mensaje: 'Gasto no encontrado.' });
  }

  if (gasto.usuario_id !== req.usuario.id) {
    return res.status(403).json({ mensaje: 'No tienes permiso para eliminar este gasto.' });
  }

  if (gasto.foto) {
    const rutaArchivo = path.join(__dirname, gasto.foto);
    if (fs.existsSync(rutaArchivo)) {
      try {
        fs.unlinkSync(rutaArchivo);
      } catch (e) {}
    }
  }

  db.run('DELETE FROM gastos WHERE id = ? AND usuario_id = ?', [gastoId, req.usuario.id]);
  guardarBD();

  return res.status(200).json({ mensaje: 'Gasto eliminado correctamente.' });
});

// Obtener IP local de la PC para conectar el celular físico
function obtenerIpLocal() {
  const interfaces = os.networkInterfaces();
  for (const nombre of Object.keys(interfaces)) {
    for (const red of interfaces[nombre]) {
      if (red.family === 'IPv4' && !red.internal) {
        return red.address;
      }
    }
  }
  return 'localhost';
}

// Inicializar Base de Datos y levantar servidor
async function iniciarServidor() {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const bufferArchivo = fs.readFileSync(DB_PATH);
    db = new SQL.Database(bufferArchivo);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      correo TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS gastos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      descripcion TEXT NOT NULL,
      monto REAL NOT NULL,
      categoria TEXT NOT NULL,
      fecha TEXT NOT NULL,
      nota TEXT,
      foto TEXT,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    );
  `);
  guardarBD();

  app.listen(PORT, '0.0.0.0', () => {
    const ip = obtenerIpLocal();
    console.log('====================================================');
    console.log(`Servidor local PC:          http://localhost:${PORT}`);
    console.log(`URL para tu celular físico: http://${ip}:${PORT}`);
    console.log('====================================================');
  });
}

iniciarServidor();