import { Router } from 'express';
import authRoutes from './auth.routes';
import studentRoutes from './student.routes';
import attendanceRoutes from './attendance.routes';
import chatbotRoutes from './chatbot.routes';
import verificationRoutes from './verification.routes';
import justificationRoutes from './justification.routes';
import reportsRoutes from './reports.routes';
import userRoutes from './user.routes';
import courseRoutes from './course.routes';
import scheduleConfigRoutes from './scheduleConfig.routes';

const router = Router();

// Endpoint de verificación de salud de la API
router.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/courses', courseRoutes);
router.use('/schedules', scheduleConfigRoutes);
router.use('/students', studentRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/chatbot', chatbotRoutes);
router.use('/verifications', verificationRoutes);
router.use('/justifications', justificationRoutes);
router.use('/reports', reportsRoutes);

export default router;

/* ejemplo 

import { Router } from 'express';

// --- Auth ---
import authRoutes from './auth/auth.route';

// --- Usuarios y Roles ---
import userRoutes from './user/user.route';
import rolRoutes from './rol/rol.route';

// --- Estudiantes y Tutores ---
import studentRoutes from './student/student.route';
import guardianRoutes from './guardian/guardian.route';
import studentGuardianRoutes from './student_guardian/student-guardian.route';

// --- Año Académico y Grados/Secciones ---
import academicYearRoutes from './academic_year/academic_year.route';
import gradeRoutes from './grade/grade.route';
import sectionRoutes from './section/section.route';
import gradeSectionVacancieRoutes from './grade_section_vacancies/grade_section_vacancie.route';

// --- Documentos y Requisitos ---
import documentTypeRoutes from './document_types/document_type.route';
import documentRoutes from './documents/document.route';
import enrollmentRequirementRoutes from './enrollment_requirements/enrollment_requirement.route';

// --- Lista de Espera ---
import waitlistRoutes from './waitlists/waitlist.route';

// --- Matrículas ---
import enrollmentRoutes from './enrollments/enrollment.route';
import emailRoutes from './messages/email.route';
import backupRoutes from './backup/backup.route';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});


// --- Auth ---
router.use('/auth', authRoutes);

// --- Usuarios y Roles ---
router.use('/users', userRoutes);
router.use('/rols', rolRoutes);

// --- Estudiantes y Tutores ---
router.use('/students', studentRoutes);
router.use('/guardians', guardianRoutes);
router.use('/student-guardians', studentGuardianRoutes);

// --- Año Académico y Grados/Secciones ---
router.use('/academic-years', academicYearRoutes);
router.use('/grades', gradeRoutes);
router.use('/sections', sectionRoutes);
router.use('/grade_section_vacancies', gradeSectionVacancieRoutes);

// --- Documentos y Requisitos ---
router.use('/document-types', documentTypeRoutes);
router.use('/documents', documentRoutes);
router.use('/enrollment_requirements', enrollmentRequirementRoutes);

// --- Lista de Espera ---
router.use('/waitlists', waitlistRoutes);

// --- Matrículas ---
router.use('/enrollments', enrollmentRoutes);

// --- Correos a padres ---
router.use('/emails', emailRoutes);

// --- Backups de base de datos ---
router.use('/backup', backupRoutes);

export default router;


*/
