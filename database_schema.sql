-- =============================================================================
-- ESQUEMA DE BASE DE DATOS COMPLETO - CONTROL DE ASISTENCIAS Y CHATBOT
-- MOTOR: MySQL 5.7+ / MySQL 8.0+ / MariaDB
-- NOMBRES DE TABLAS: MAYÚSCULA Y EN ESPAÑOL
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `sistema_asistencias` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `sistema_asistencias`;

-- Deshabilitar llaves foráneas para recreación limpia en caso de re-ejecución
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `INTERACCIONES_CHATBOT`;
DROP TABLE IF EXISTS `JUSTIFICACIONES`;
DROP TABLE IF EXISTS `VERIFICACIONES`;
DROP TABLE IF EXISTS `ASISTENCIAS`;
DROP TABLE IF EXISTS `ESTUDIANTES`;
DROP TABLE IF EXISTS `CURSOS`;
DROP TABLE IF EXISTS `USUARIOS`;
DROP TABLE IF EXISTS `ROLES`;

SET FOREIGN_KEY_CHECKS = 1;

-- -----------------------------------------------------------------------------
-- 1. TABLA: ROLES (Roles del Sistema)
-- -----------------------------------------------------------------------------
CREATE TABLE `ROLES` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `name` VARCHAR(255) UNIQUE NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. TABLA: USUARIOS (Usuarios del Sistema: Admin, Docente, Padre)
-- -----------------------------------------------------------------------------
CREATE TABLE `USUARIOS` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `email` VARCHAR(255) UNIQUE NOT NULL,
  `password` VARCHAR(255) NOT NULL,
  `firstName` VARCHAR(255) NOT NULL,
  `lastName` VARCHAR(255) NOT NULL,
  `isActive` TINYINT DEFAULT 1 NOT NULL,
  `rol_id` INT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FK_USUARIOS_ROLES` FOREIGN KEY (`rol_id`) 
    REFERENCES `ROLES` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. TABLA: CURSOS (Aulas / Cursos)
-- -----------------------------------------------------------------------------
CREATE TABLE `CURSOS` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `level` VARCHAR(255) NOT NULL, -- 'Primaria', 'Secundaria', 'Inicial'
  `teacher_user_id` INT NULL, -- Profesor / Tutor Responsable del Aula
  PRIMARY KEY (`id`),
  CONSTRAINT `FK_CURSOS_USUARIOS_DOCENTE` FOREIGN KEY (`teacher_user_id`) 
    REFERENCES `USUARIOS` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. TABLA: ESTUDIANTES (Nómina de Estudiantes)
-- -----------------------------------------------------------------------------
CREATE TABLE `ESTUDIANTES` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `firstName` VARCHAR(255) NOT NULL,
  `lastName` VARCHAR(255) NOT NULL,
  `dni` VARCHAR(255) UNIQUE NOT NULL,
  `guardianName` VARCHAR(255) NOT NULL,
  `guardianPhone` VARCHAR(255) NOT NULL, -- Teléfono del apoderado para Chatbot
  `course_id` INT NULL,
  `parent_user_id` INT NULL, -- Vínculo al usuario apoderado registrado en USUARIOS
  PRIMARY KEY (`id`),
  CONSTRAINT `FK_ESTUDIANTES_CURSOS` FOREIGN KEY (`course_id`) 
    REFERENCES `CURSOS` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `FK_ESTUDIANTES_USUARIOS_PADRE` FOREIGN KEY (`parent_user_id`) 
    REFERENCES `USUARIOS` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. TABLA: ASISTENCIAS (Registros de Asistencia Diaria)
-- -----------------------------------------------------------------------------
CREATE TABLE `ASISTENCIAS` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `date` DATE NOT NULL,
  `shift` VARCHAR(255) DEFAULT 'mañana' NOT NULL, -- 'mañana', 'tarde'
  `checkInTime` TIME NULL, -- Hora exacta de llegada / marcado (ej. 07:54:00)
  `status` VARCHAR(255) NOT NULL, -- 'presente', 'ausente', 'tarde', 'justificado'
  `justificationReason` TEXT NULL,
  `sessionDurationSeconds` INT NULL, -- Tiempo en segundos desde que inició la sesión hasta que se guardó
  `student_id` INT NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FK_ASISTENCIAS_ESTUDIANTES` FOREIGN KEY (`student_id`) 
    REFERENCES `ESTUDIANTES` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. TABLA: VERIFICACIONES (Verificación Presencial en Aula)
-- -----------------------------------------------------------------------------
CREATE TABLE `VERIFICACIONES` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `attendance_id` INT NOT NULL,
  `isCoincident` TINYINT DEFAULT 1 NOT NULL, -- 1 = Coincide, 0 = Discrepancia
  `observation` TEXT NULL,
  `verificationDate` DATETIME DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FK_VERIFICACIONES_ASISTENCIAS` FOREIGN KEY (`attendance_id`) 
    REFERENCES `ASISTENCIAS` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. TABLA: JUSTIFICACIONES (Gestión de Justificaciones)
-- -----------------------------------------------------------------------------
CREATE TABLE `JUSTIFICACIONES` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `student_id` INT NOT NULL,
  `absenceDate` DATE NOT NULL,
  `reason` TEXT NOT NULL,
  `documentUrl` LONGTEXT NULL, -- URL o base64/nombre del documento o imagen adjunta (ej. receta médica, certificado)
  `channel` VARCHAR(255) DEFAULT 'web' NOT NULL, -- 'web', 'whatsapp', 'presencial'
  `status` VARCHAR(255) DEFAULT 'pendiente' NOT NULL, -- 'pendiente', 'aprobado', 'rechazado'
  `registeredAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `FK_JUSTIFICACIONES_ESTUDIANTES` FOREIGN KEY (`student_id`) 
    REFERENCES `ESTUDIANTES` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. TABLA: INTERACCIONES_CHATBOT (Logs del Chatbot de Apoderados)
-- -----------------------------------------------------------------------------
CREATE TABLE `INTERACCIONES_CHATBOT` (
  `id` INT AUTO_INCREMENT NOT NULL,
  `parentPhone` VARCHAR(255) NOT NULL,
  `messageReceived` LONGTEXT NOT NULL,
  `messageSent` LONGTEXT NOT NULL,
  `resolvedIntent` VARCHAR(255) NULL, -- 'check_attendance', 'report_justification'
  `timestamp` TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- INSERCIÓN DE DATOS SEMILLA (DATOS INICIALES Y DE PRUEBA DEL SISTEMA)
-- =============================================================================

-- A. Roles por Defecto
INSERT INTO `ROLES` (`id`, `name`) VALUES
(1, 'admin'),
(2, 'docente'),
(3, 'padre');

-- B. Usuarios por Defecto (Admin, Maestro, Padres para cada estudiante)
-- Admin: admin01escuela@gmail.com | Password: admin_123
-- Maestro: maestro01escuela@gmail.com | Password: maestro_123
-- Padre 1 (Juan Andrés): padre01escuela@gmail.com | Password: padre_123
-- Padre 2 (Sofía Elena): padre02escuela@gmail.com | Password: padre_123
-- Padre 3 (Mateo Lucas): padre03escuela@gmail.com | Password: padre_123
INSERT INTO `USUARIOS` (`id`, `email`, `password`, `firstName`, `lastName`, `isActive`, `rol_id`) VALUES
(1, 'admin01escuela@gmail.com', '$2b$10$hOuA024QAWrDxbFNyEtdsu0Xli5xaS8b3gp4FbkP8KmeHQdZRS6/q', 'Administrador', 'Sistema', 1, 1),
(2, 'maestro01escuela@gmail.com', '$2b$10$8xGAydTtN9hMrSAnU.6RFuLt3CDtpEagayzX0jQ7JrOn3.OMmamgy', 'Profesor', 'Ejemplo', 1, 2),
(3, 'padre01escuela@gmail.com', '$2b$10$aDY/EYFiKoPB/6ZZZPdpqu53zjEgYHUJ4KH5B9XCpHw0m.eHZVHJ6', 'María', 'Quispe (Apoderada)', 1, 3),
(4, 'padre02escuela@gmail.com', '$2b$10$aDY/EYFiKoPB/6ZZZPdpqu53zjEgYHUJ4KH5B9XCpHw0m.eHZVHJ6', 'Carlos', 'Gómez (Apoderado)', 1, 3),
(5, 'padre03escuela@gmail.com', '$2b$10$aDY/EYFiKoPB/6ZZZPdpqu53zjEgYHUJ4KH5B9XCpHw0m.eHZVHJ6', 'Ana', 'Mendoza (Apoderada)', 1, 3);

-- C. Aulas y Secciones por Defecto (Nivel Secundaria con Docente Responsable)
INSERT INTO `CURSOS` (`id`, `name`, `level`, `teacher_user_id`) VALUES
(1, '3ro de Secundaria', 'Secundaria', 2),
(2, '4to de Secundaria', 'Secundaria', 2);

-- D. Estudiantes de Ejemplo Vinculados a sus Usuarios Apoderados
INSERT INTO `ESTUDIANTES` (`id`, `firstName`, `lastName`, `dni`, `guardianName`, `guardianPhone`, `course_id`, `parent_user_id`) VALUES
(1, 'Juan Andrés', 'Pérez Quispe', '72839401', 'María Quispe', '+51999999999', 1, 3),
(2, 'Sofía Elena', 'Gómez Torres', '74920182', 'Carlos Gómez', '+51988888888', 1, 4),
(3, 'Mateo Lucas', 'Rojas Mendoza', '71029384', 'Ana Mendoza', '+51977777777', 2, 5);

-- E. Registros de Asistencia Diaria
INSERT INTO `ASISTENCIAS` (`id`, `date`, `shift`, `checkInTime`, `status`, `justificationReason`, `student_id`) VALUES
(1, '2026-09-15', 'mañana', '07:50:00', 'presente', NULL, 1),
(2, '2026-09-15', 'mañana', '07:52:00', 'presente', NULL, 2),
(3, '2026-09-15', 'mañana', '07:55:00', 'presente', NULL, 3),
(4, '2026-09-16', 'mañana', '07:48:00', 'presente', NULL, 1),
(5, '2026-09-16', 'mañana', '08:14:00', 'tarde', NULL, 2),
(6, '2026-09-16', 'mañana', '07:58:00', 'presente', NULL, 3),
(7, '2026-09-17', 'mañana', NULL, 'justificado', 'Cita Médica Pediatría - Clínica San Pablo (Justificación Aprobada)', 1),
(8, '2026-09-17', 'mañana', '07:50:00', 'presente', NULL, 2),
(9, '2026-09-17', 'mañana', '07:54:00', 'presente', NULL, 3),
(10, '2026-09-18', 'mañana', '07:51:00', 'presente', NULL, 1),
(11, '2026-09-18', 'mañana', '07:53:00', 'presente', NULL, 2),
(12, '2026-09-18', 'mañana', '07:57:00', 'presente', NULL, 3),
(13, '2026-09-19', 'mañana', '07:54:00', 'presente', NULL, 1),
(14, '2026-09-19', 'mañana', NULL, 'ausente', 'Inasistencia reportada por apoderado vía Chatbot (Pendiente de aprobación)', 2),
(15, '2026-09-19', 'mañana', '07:59:00', 'presente', NULL, 3);

-- F. Gestión de Justificaciones
INSERT INTO `JUSTIFICACIONES` (`id`, `student_id`, `absenceDate`, `reason`, `channel`, `status`, `registeredAt`) VALUES
(1, 1, '2026-09-17', 'Atención médica pediátrica programada por cuadro de alergia. Adjunta descanso médico.', 'web', 'aprobado', '2026-09-17 08:30:00'),
(2, 2, '2026-09-19', 'Buenas días profesor, reporto que mi hija Sofía no asistirá hoy por tener fiebre alta y dolor de cabeza. Adjuntaré la receta médica.', 'whatsapp', 'pendiente', '2026-09-19 07:45:12');

-- G. Verificaciones en Aula
INSERT INTO `VERIFICACIONES` (`id`, `attendance_id`, `isCoincident`, `observation`, `verificationDate`) VALUES
(1, 7, 1, 'Verificación presencial en aula coincide con justificación médica aceptada', '2026-09-17 09:00:00'),
(2, 14, 0, 'Discrepancia: Alumno ausente en aula. Apoderado envió justificación vía Chatbot WhatsApp pendiente de revisión por el docente.', '2026-09-19 08:15:00');

-- H. Historial de Interacciones del Chatbot WhatsApp
INSERT INTO `INTERACCIONES_CHATBOT` (`id`, `parentPhone`, `messageReceived`, `messageSent`, `resolvedIntent`, `timestamp`) VALUES
(1, '+51988888888', 'Hola, quiero justificar la falta de mi hija Sofía Gómez para el día de hoy por salud.', '¡Hola Carlos Gómez! He registrado su solicitud de justificación por enfermedad para Sofía Elena Gómez Torres el día 19/09/2026. Ha sido enviada al docente para su aprobación.', 'report_justification', '2026-09-19 07:45:12');

-- I. Configuración Institucional de Horarios Escolares por Turno (Mañana y Tarde)
DROP TABLE IF EXISTS `CONFIGURACION_HORARIOS`;

CREATE TABLE `CONFIGURACION_HORARIOS` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `shift` VARCHAR(20) NOT NULL UNIQUE,
  `entryTime` VARCHAR(10) NOT NULL DEFAULT '08:00',
  `toleranceTime` VARCHAR(10) NOT NULL DEFAULT '08:30',
  `cutoffTime` VARCHAR(10) NOT NULL DEFAULT '09:00',
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `CONFIGURACION_HORARIOS` (`id`, `shift`, `entryTime`, `toleranceTime`, `cutoffTime`) VALUES
(1, 'mañana', '08:00', '08:30', '09:00'),
(2, 'tarde', '13:30', '14:00', '14:30');


