const http = require('http');

function request(options, data) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, data: body }));
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function runTests() {
  console.log('====================================================');
  console.log('  REPORTE DE CALIDAD: PRUEBAS DE REGRESIÓN Y SMOKE  ');
  console.log('====================================================\n');
  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  [FAIL] ${name}: ${err.message}`);
    }
  }

  await test('Backend Healthcheck (/api/health)', async () => {
    const res = await request({ hostname: 'localhost', port: 3000, path: '/api/health', method: 'GET' });
    if (res.status !== 200 || !res.data.includes('ok')) throw new Error(`Status: ${res.status}`);
  });

  await test('Validación Login - Credenciales erróneas rechazan con 400', async () => {
    const payload = JSON.stringify({ email: 'fake@escuela.com', password: 'bad' });
    const res = await request({
      hostname: 'localhost', port: 3000, path: '/api/auth/login', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length }
    }, payload);
    if (res.status !== 400) throw new Error(`Esperaba 400, recibido: ${res.status}`);
  });

  await test('Disponibilidad de Cursos (/api/courses)', async () => {
    const res = await request({ hostname: 'localhost', port: 3000, path: '/api/courses', method: 'GET' });
    if (res.status !== 200) throw new Error(`Status: ${res.status}`);
    const courses = JSON.parse(res.data);
    if (!Array.isArray(courses) || courses.length === 0) throw new Error('No hay cursos');
  });

  await test('Disponibilidad de Estudiantes (/api/students)', async () => {
    const res = await request({ hostname: 'localhost', port: 3000, path: '/api/students', method: 'GET' });
    if (res.status !== 200) throw new Error(`Status: ${res.status}`);
    const students = JSON.parse(res.data);
    if (!Array.isArray(students) || students.length === 0) throw new Error('No hay estudiantes');
  });

  await test('Regla de Negocio: Rechazo de Asistencia en Fin de Semana', async () => {
    const payload = JSON.stringify({ studentId: 1, courseId: 1, date: '2026-10-25', status: 'presente' });
    const res = await request({
      hostname: 'localhost', port: 3000, path: '/api/attendance/record', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length }
    }, payload);
    if (res.status !== 400 || !res.data.includes('fin de semana')) throw new Error(`Status: ${res.status}`);
  });

  await test('Regla de Negocio: Rechazo de Asistencia Fuera de Horario Escolar', async () => {
    const payload = JSON.stringify({ studentId: 1, courseId: 1, date: '2026-10-26', status: 'presente', timestamp: '2026-10-26 23:00:00' });
    const res = await request({
      hostname: 'localhost', port: 3000, path: '/api/attendance/record', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length }
    }, payload);
    if (res.status !== 400 || !res.data.includes('horario escolar')) throw new Error(`Status: ${res.status}`);
  });

  await test('Historial de Asistencias por Estudiante (/api/attendance/student/:id)', async () => {
    const res = await request({ hostname: 'localhost', port: 3000, path: '/api/attendance/student/1', method: 'GET' });
    if (res.status !== 200) throw new Error(`Status: ${res.status}`);
    const hist = JSON.parse(res.data);
    if (!Array.isArray(hist)) throw new Error('Historial inválido');
  });

  console.log(`\n====================================================`);
  console.log(`  RESULTADO FINAL: ${passed}/${total} pruebas pasadas con éxito.`);
  console.log(`====================================================\n`);
}

runTests();
