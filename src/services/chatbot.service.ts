import { StudentRepository } from '../repositories/student.repository';
import { AttendanceRepository } from '../repositories/attendance.repository';
import { AppDataSource } from '../config/database';
import { ChatbotInteraction } from '../entities/ChatbotInteraction.entity';
import { justificationService } from './justification.service';
import { geminiService } from './gemini.service';

export interface ChatbotResponse {
  reply: string;
  bubbles: string[];
  quickReplies?: string[];
}

interface JustificationDraftSession {
  step: 'AWAIT_DATE_SELECTION' | 'AWAIT_REASON' | 'AWAIT_ATTACHMENT_CONFIRMATION';
  studentId: number;
  studentName: string;
  candidateDates: string[];
  selectedDate?: string;
  reason?: string;
  documentUrl?: string;
  fileName?: string;
}

interface ParentChatSession {
  activeStudentId?: number;
  draft?: JustificationDraftSession;
  lastKnownStudentIds?: string;
}

// Almacenamiento en memoria de sesiones activas del chatbot por teléfono de apoderado
const activeSessions: { [phone: string]: ParentChatSession } = {};

function buildResponse(bubbles: string[], quickReplies?: string[]): ChatbotResponse {
  return {
    reply: bubbles.join('\n\n'),
    bubbles,
    quickReplies: quickReplies || []
  };
}

export class ChatbotService {
  async handleParentMessage(
    phone: string,
    message: string,
    documentUrl?: string,
    fileName?: string
  ): Promise<ChatbotResponse> {
    const cleanMessage = (message || '').trim().toLowerCase();
    let resolvedIntent = 'unknown';

    // 1. Obtener todos los estudiantes para resolver de forma flexible los hijos del apoderado
    const allStudents = await StudentRepository.find({
      relations: ['course', 'parentUser'],
    });

    // Helper para extraer los últimos 9 dígitos numéricos del teléfono
    const cleanDigits = (p: string) => (p || '').replace(/\D/g, '').slice(-9);
    const targetDigits = cleanDigits(phone);

    // Encontrar coincidencias directas por teléfono exacto o últimos dígitos
    let matchedStudents = allStudents.filter(s => {
      if (!s.guardianPhone) return false;
      if (s.guardianPhone === phone) return true;
      if (targetDigits.length >= 7 && cleanDigits(s.guardianPhone) === targetDigits) return true;
      return false;
    });

    // Si encontramos al menos un hijo, buscar todos sus hermanos (mismo parentUser.id o mismo apoderado)
    const parentUserIds = new Set(
      matchedStudents
        .map(s => s.parentUser?.id)
        .filter((id): id is number => typeof id === 'number')
    );

    if (parentUserIds.size > 0) {
      allStudents.forEach(s => {
        if (s.parentUser?.id && parentUserIds.has(s.parentUser.id)) {
          if (!matchedStudents.some(ms => ms.id === s.id)) {
            matchedStudents.push(s);
          }
        }
      });
    }

    if (matchedStudents.length === 0) {
      matchedStudents = allStudents.slice(0, 5);
    }

    const students = matchedStudents;

    if (students.length === 0) {
      return buildResponse([
        'Hola. No hemos encontrado ningún estudiante registrado en nuestro sistema con este número.',
        'Por favor póngase en contacto con la administración del colegio para verificar sus datos.'
      ]);
    }

    if (!activeSessions[phone]) {
      activeSessions[phone] = {};
    }
    const session = activeSessions[phone];

    // Helper para coincidencias flexibles
    const matchesAny = (text: string, keywords: string[]): boolean => {
      return keywords.some(k => text.includes(k));
    };

    // Detección automática si se agregó un nuevo hijo en el sistema
    const currentStudentIds = students.map(s => s.id).sort().join(',');
    if (session.lastKnownStudentIds && session.lastKnownStudentIds !== currentStudentIds && students.length > 1) {
      session.lastKnownStudentIds = currentStudentIds;
      session.activeStudentId = undefined;
      delete session.draft;
      const childList = students.map((s, idx) => `${idx + 1}️⃣ *${s.firstName} ${s.lastName}* (${s.course?.name || 'Secundaria'})`).join('\n');
      return buildResponse(
        [
          `👋 ¡Hola! Hemos detectado la incorporación de un nuevo estudiante a su cargo. Ahora tiene *${students.length} estudiantes matriculados*:\n\n${childList}`,
          'Por favor seleccione sobre cuál de ellos desea consultar hoy:'
        ],
        students.map(s => `👦 ${s.firstName} ${s.lastName}`)
      );
    }
    session.lastKnownStudentIds = currentStudentIds;

    // A) Si el apoderado pide explícitamente cambiar de hijo o indica que era para otro hijo
    const isSwitchChild = matchesAny(cleanMessage, [
      'cambiar hijo', 'cambiar de hijo', 'otro hijo', 'elegir hijo', 'seleccionar hijo',
      'cambiar estudiante', 'cambiar alumno', 'era para otro hijo', 'es para otro hijo',
      'era para mi otro hijo', 'es para mi otro hijo', 'para mi otro hijo', 'no es para el',
      'no es para él', 'no es para ella', 'era para mi otra hija'
    ]);

    if (isSwitchChild && students.length > 1) {
      session.activeStudentId = undefined;
      delete session.draft;
      const childList = students.map((s, idx) => `${idx + 1}️⃣ *${s.firstName} ${s.lastName}* (${s.course?.name || 'Secundaria'})`).join('\n');
      return buildResponse(
        [
          `Tiene *${students.length} hijos matriculados* a su cargo:\n\n${childList}`,
          'Por favor, presione o escriba el nombre del hijo sobre el cual desea consultar o justificar:'
        ],
        students.map(s => `👦 ${s.firstName} ${s.lastName}`)
      );
    }

    // B) Verificar si en el mensaje escribió el nombre de alguno de sus hijos (con resolución de ambigüedad)
    const matchingStudents = students.filter(s => {
      const fn = s.firstName.toLowerCase().trim();
      const ln = s.lastName.toLowerCase().trim();
      const words = fn.split(/\s+/).filter(w => w.length >= 3);
      return cleanMessage.includes(fn) || cleanMessage.includes(ln) || words.some(w => cleanMessage.includes(w));
    });

    let matchedStudentByName: any = null;

    if (matchingStudents.length === 1) {
      matchedStudentByName = matchingStudents[0];
      session.activeStudentId = matchedStudentByName.id;
      if (session.draft && session.draft.studentId !== matchedStudentByName.id) {
        session.draft.studentId = matchedStudentByName.id;
        session.draft.studentName = matchedStudentByName.firstName;
      }
    } else if (matchingStudents.length > 1) {
      // Ambigüedad detectada (ej. escribió "el de juan" y tiene "Juan Andrés" y "Juanito Jr.")
      const ambiguousList = matchingStudents.map((s, idx) => `${idx + 1}️⃣ *${s.firstName} ${s.lastName}* (${s.course?.name || 'Secundaria'})`).join('\n');
      return buildResponse(
        [
          `Encontré más de un estudiante que coincide con tu consulta:\n\n${ambiguousList}`,
          'Por favor presiona o especifica a cuál de ellos te refieres:'
        ],
        matchingStudents.map(s => `👦 ${s.firstName} ${s.lastName}`)
      );
    }

    // C) Si tiene 2 o más hijos y aún no ha seleccionado a ninguno
    if (students.length > 1 && !session.activeStudentId) {
      // Si Gemini está disponible y el usuario hizo una pregunta o saludo conversacional, responder con datos reales
      if (geminiService.isAvailable()) {
        try {
          // Extraer asistencias reales de todos sus hijos para que Gemini no suponga datos inexistentes
          const realAttendanceSummary: { date: string; status: string; checkInTime?: string; reason?: string }[] = [];
          for (const s of students) {
            const atts = await AttendanceRepository.find({
              where: { student: { id: s.id } },
              order: { date: 'DESC' },
              take: 3
            });
            atts.forEach(a => {
              realAttendanceSummary.push({
                date: a.date,
                status: `${s.firstName}: ${a.status.toUpperCase()}`,
                checkInTime: a.checkInTime,
                reason: a.justificationReason
              });
            });
          }

          const geminiResp = await geminiService.generateChatResponse(message, {
            studentFirstName: students.map(s => s.firstName).join(' y '),
            courseName: students.map(s => `${s.firstName}: ${s.course?.name || 'Secundaria'}`).join(', '),
            recentAttendances: realAttendanceSummary,
            recentJustifications: [],
            candidateAbsenceDates: [],
            siblings: students.map(s => `${s.firstName} ${s.lastName}`)
          });

          if (geminiResp && geminiResp.bubbles && geminiResp.bubbles.length > 0) {
            // Incluir botones con los nombres de los hijos para que pueda seleccionar cualquiera en 1 clic
            const childButtons = students.map(s => `👦 ${s.firstName} ${s.lastName}`);
            const finalQuicks = [...childButtons];
            geminiResp.quickReplies.forEach(qr => {
              if (!finalQuicks.includes(qr) && finalQuicks.length < 5) {
                finalQuicks.push(qr);
              }
            });

            return buildResponse(geminiResp.bubbles, finalQuicks);
          }
        } catch (geminiInitErr: any) {
          console.warn('[ChatbotService] Error invocando Gemini en saludo multi-hijo:', geminiInitErr.message);
        }
      }

      const childList = students.map((s, idx) => `${idx + 1}️⃣ *${s.firstName} ${s.lastName}* (${s.course?.name || 'Secundaria'})`).join('\n');
      return buildResponse(
        [
          `👋 ¡Hola! En el sistema figuran *${students.length} estudiantes matriculados* a su cargo:\n\n${childList}`,
          'Por favor, seleccione sobre cuál de ellos desea consultar hoy:'
        ],
        students.map(s => `👦 ${s.firstName} ${s.lastName}`)
      );
    }

    // Estudiante activo determinado
    const student = (session.activeStudentId ? students.find(s => s.id === session.activeStudentId) : null) || students[0];
    session.activeStudentId = student.id;

    // Si el usuario acaba de seleccionar al hijo haciendo clic en su botón/nombre (sin otra acción)
    if (students.length > 1 && matchedStudentByName && !matchesAny(cleanMessage, ['asistencia', 'falta', 'justificar', 'estado', 'tardanza', 'reporte', 'cita', 'medico', 'médico'])) {
      const attCount = await AttendanceRepository.count({ where: { student: { id: student.id } } });
      const note = attCount === 0 ? '\n\nℹ️ _Nota: Su hijo(a) aún no tiene reporte de asistencias registrado en el sistema._' : '';
      return buildResponse(
        [
          `✓ Has seleccionado a *${student.firstName} ${student.lastName}* (${student.course?.name || 'Secundaria'}).${note}`,
          `¿En qué te puedo orientar hoy respecto a *${student.firstName}*?`
        ],
        ['📋 Ver Asistencias', '📝 Justificar Inasistencia', '📌 Estado de Solicitudes', '🔄 Cambiar de Hijo']
      );
    }

    // Opción global de cancelación de flujo
    if (matchesAny(cleanMessage, ['cancelar', 'salir', 'parar', 'no quiero', 'reiniciar', 'volver', 'stop', 'cancelar y empezar'])) {
      delete session.draft;
      const quicks = ['📋 Ver Asistencias', '📝 Justificar Inasistencia', '📌 Estado de Solicitudes'];
      if (students.length > 1) quicks.push('🔄 Cambiar de Hijo');
      return buildResponse(
        [
          '✓ Flujo cancelado. El borrador ha sido descartado.',
          `¿En qué más te puedo ayudar hoy respecto a *${student.firstName}*?`
        ],
        quicks
      );
    }

    // D) MANEJO DE DESACUERDOS / MALENTENDIDOS ("eso no es lo que te pedí", "a eso no me refería", etc.)
    const isMisunderstanding = matchesAny(cleanMessage, [
      'eso no es lo que yo te pedi', 'eso no es lo que te pedi', 'eso no es lo que te pedí',
      'no es lo que te pedi', 'no es lo que te pedí', 'no es lo que pedi', 'no es lo que pedí',
      'eso no es lo que me refiera', 'eso no es lo que me referia', 'eso no es a lo que me referia', 'eso no es a lo que me refería',
      'a eso no me referia', 'a eso no me refería', 'no me refiero a eso', 'no me referia a eso', 'no me refería a eso',
      'no estas haciendo lo que te solicite', 'no estás haciendo lo que te solicité',
      'no estas haciendo lo que te pedi', 'no estás haciendo lo que te pedí',
      'no es lo que solicite', 'no es lo que solicité',
      'te equivocaste', 'te has equivocado', 'estas equivocado', 'estás equivocado',
      'no entendiste', 'entendiste mal', 'me entendiste mal',
      'no era eso', 'eso no es', 'te confundiste', 'estas mal', 'estás mal'
    ]);

    if (isMisunderstanding) {
      if (session.draft) {
        const quicks: string[] = [];
        if (students.length > 1) quicks.push('🔄 Era para otro hijo');
        quicks.push('📅 Cambiar Fecha');
        quicks.push('✏️ Cambiar Motivo');
        quicks.push('❌ Cancelar');
        return buildResponse(
          [
            'Disculpa la confusión 🙏. Permíteme ayudarte a corregirlo inmediatamente.',
            `Actualmente estábamos registrando una justificación para *${student.firstName}*${session.draft.selectedDate ? ` (Fecha: *${this.formatDateFriendly(session.draft.selectedDate)}*)` : ''}${session.draft.reason ? ` con motivo: _"${session.draft.reason}"_` : ''}.`,
            '¿Qué dato no cuadró o qué deseas modificar?'
          ],
          quicks
        );
      } else {
        const quicks: string[] = ['📋 Ver Asistencias', '📝 Justificar Inasistencia', '📌 Estado de Solicitudes'];
        if (students.length > 1) quicks.unshift('🔄 Cambiar de Hijo');
        return buildResponse(
          [
            'Lamento la confusión y el malentendido 🙏. Estoy aquí para asistirte de la mejor manera.',
            'Por favor coméntame con tus palabras qué necesitas realizar, o selecciona una de las opciones rápidas:'
          ],
          quicks
        );
      }
    }

    // Botones directos de corrección en borrador activo
    if (session.draft && matchesAny(cleanMessage, ['cambiar fecha', 'corregir fecha', 'otra fecha'])) {
      session.draft.step = 'AWAIT_DATE_SELECTION';
      const attendances = await AttendanceRepository.find({
        where: { student: { id: student.id } },
        order: { date: 'DESC' },
        take: 10
      });
      const candidateDates = attendances
        .filter(a => a.status === 'ausente' || a.status === 'tarde')
        .map(a => a.date);
      session.draft.candidateDates = candidateDates;
      const dateList = candidateDates.length > 0
        ? candidateDates.map((d, i) => `${i + 1}️⃣ *${this.formatDateFriendly(d)}*`).join('\n')
        : '_(No hay inasistencias recientes registradas)_';
      
      const quicks = [...candidateDates.slice(0, 3), '❌ Cancelar'];
      if (students.length > 1) quicks.unshift('🔄 Era para otro hijo');
      return buildResponse(
        [
          `📅 De acuerdo, vamos a cambiar la fecha para *${student.firstName}*.`,
          `Por favor selecciona o escribe la fecha correcta de inasistencia:\n\n${dateList}`
        ],
        quicks
      );
    }

    if (session.draft && matchesAny(cleanMessage, ['cambiar motivo', 'corregir motivo', 'otro motivo'])) {
      session.draft.step = 'AWAIT_REASON';
      return buildResponse(
        [
          `✏️ De acuerdo. Por favor escribe el **nuevo motivo o sustento** de la inasistencia para *${student.firstName}*:`,
          '💡 Puedes redactarlo libremente (ej. "Cita médica en el hospital", "Descanso por salud", "Emergencia familiar").'
        ],
        ['Cita médica presencial', 'Descanso médico por salud', 'Emergencia familiar', '❌ Cancelar']
      );
    }

    const draft = session.draft;

    // =========================================================================
    // ETAPA 1: MANEJO DE SESIÓN EN CURSO DE JUSTIFICACIÓN PASO A PASO CON CORRECCIONES
    // =========================================================================
    if (draft && draft.studentId === student.id) {

      // PASO 1.1: EL PADRE SELECCIONA LA FECHA DE LA INASISTENCIA (O DÍA DE LA SEMANA)
      if (draft.step === 'AWAIT_DATE_SELECTION') {
        resolvedIntent = 'justification_flow_date';
        let selectedDate = this.parseDateSelection(cleanMessage, draft.candidateDates);

        // Si el usuario no escribió fecha pero escribió el motivo con posible intención de adjuntar documento
        if (!selectedDate) {
          const { cleanReason, hasAttachmentIntent } = this.cleanReasonText(message);
          if (cleanReason && cleanReason.length >= 3 && !matchesAny(cleanMessage, ['opcion', 'opción', 'fecha'])) {
            draft.reason = cleanReason;
            const dateList = draft.candidateDates.length > 0
              ? draft.candidateDates.map((d, index) => `${index + 1}️⃣ *${this.formatDateFriendly(d)}*`).join('\n')
              : '_(Por favor escribe la fecha en la que faltó, ej. "el 16 de octubre")_';
            return buildResponse(
              [
                `📝 Tomé nota del motivo: *"${cleanReason}"*.`,
                `Ahora, por favor selecciona o escribe para qué **fecha** corresponde la inasistencia:\n\n${dateList}`
              ],
              [...draft.candidateDates.slice(0, 3), '❌ Cancelar']
            );
          }
        }

        // Si aún no hay fecha identificada, solicitarla amablemente sin asumir por defecto
        if (!selectedDate) {
          const dateList = draft.candidateDates.length > 0
            ? draft.candidateDates.map((d, index) => `${index + 1}️⃣ *${this.formatDateFriendly(d)}*`).join('\n')
            : '_(No hay inasistencias recientes registradas)_';
          return buildResponse(
            [
              `Por favor selecciona una fecha válida de inasistencia para *${student.firstName}*:\n\n${dateList}`,
              '💡 Puedes presionar uno de los botones sugeridos o escribir el día (ej. "el viernes", "ayer" u "opción 1"):'
            ],
            [...draft.candidateDates.slice(0, 3), '❌ Cancelar']
          );
        }

        // 1. VALIDAR ASISTENCIA REGULAR: Si el alumno estuvo PRESENTE en esa fecha
        const att = await AttendanceRepository.findByStudentAndDate(student.id, selectedDate);
        if (att && att.status === 'presente') {
          // Buscar inasistencias reales del alumno
          const actualAbsences = await AttendanceRepository.find({
            where: [
              { student: { id: student.id }, status: 'ausente' },
              { student: { id: student.id }, status: 'tarde' }
            ],
            order: { date: 'DESC' },
            take: 5
          });

          if (actualAbsences.length > 0) {
            draft.candidateDates = actualAbsences.map(a => a.date);
            const missedList = actualAbsences.map((a, i) => `${i + 1}️⃣ *${this.formatDateFriendly(a.date)}* (${a.status.toUpperCase()})`).join('\n');
            const quicks = [...actualAbsences.map(a => a.date), '❌ Cancelar'];
            if (students.length > 1) quicks.unshift('🔄 Era para otro hijo');
            return buildResponse(
              [
                `ℹ️ *Asistencia Regular*: El estudiante *${student.firstName} ${student.lastName}* cuenta con *ASISTENCIA REGULAR (PRESENTE)* registrada el día *${this.formatDateFriendly(selectedDate)}*${att.checkInTime ? ` (Ingreso: ${att.checkInTime})` : ''}.`,
                `No es necesario justificar esta fecha ya que asistió a clases normalmente. Por favor especifique otra fecha en la que sí haya faltado o registrado tardanza:\n\n${missedList}`,
                `${students.length > 1 ? '💡 _Si la justificación era para otro de sus hijos, presione "Era para otro hijo"._' : 'Por favor seleccione una de las fechas con inasistencia:'}`
              ],
              quicks
            );
          } else {
            delete session.draft;
            const quicks = ['📋 Ver Asistencias', '🏠 Menú Principal'];
            if (students.length > 1) quicks.unshift('🔄 Cambiar de Hijo');
            return buildResponse(
              [
                `ℹ️ *Asistencia Regular*: El estudiante *${student.firstName} ${student.lastName}* cuenta con *ASISTENCIA REGULAR* registrada el día *${this.formatDateFriendly(selectedDate)}* (estuvo PRESENTE en clases).`,
                `Además, revisando el historial escolar, *${student.firstName}* no registra ninguna inasistencia ni tardanza pendiente de justificar.`,
                `${students.length > 1 ? '💡 ¿Quizás la justificación era para otro de sus hijos matriculados? Puede cambiar de hijo a continuación:' : '¡Felicitaciones por la excelente asistencia escolar de su hijo!'}`
              ],
              quicks
            );
          }
        }

        // 2. Verificar si la fecha seleccionada YA cuenta con una justificación en sistema
        const justificationRepo = AppDataSource.getRepository('JUSTIFICACIONES');
        const existing: any = await justificationRepo.findOne({
          where: {
            student: { id: student.id },
            absenceDate: selectedDate
          }
        });

        if (existing) {
          if (existing.status === 'aprobado') {
            delete session.draft;
            const quicks = ['📋 Ver Asistencias', '📝 Justificar Otra Fecha'];
            if (students.length > 1) quicks.push('🔄 Cambiar de Hijo');
            return buildResponse(
              [
                `✅ *Atención*: La asistencia del día *${this.formatDateFriendly(selectedDate)}* para *${student.firstName}* ya se encuentra *APROBADA* y justificada en el sistema.`,
                'No requiere ninguna acción adicional. ¡Muchas gracias!'
              ],
              quicks
            );
          } else if (existing.status === 'rechazado') {
            draft.selectedDate = selectedDate;
            draft.reason = existing.reason;
            draft.documentUrl = existing.documentUrl;

            if (documentUrl) {
              draft.documentUrl = documentUrl;
              draft.fileName = fileName;
              return await this.finalizeJustificationRegistration(phone, student, draft, fileName, students.length > 1);
            }

            draft.step = 'AWAIT_ATTACHMENT_CONFIRMATION';
            return buildResponse(
              [
                `ℹ️ La solicitud del día *${this.formatDateFriendly(selectedDate)}* fue *RECHAZADA* anteriormente por falta de evidencia o sustento médico.`,
                `• **Motivo registrado**: "${existing.reason}"`,
                '📎 Para subsanarla y volver a enviarla al docente, adjunta tu constancia o receta médica presionando el botón de **clip** 📎 en la parte inferior.\n\nO si deseas redactar un nuevo motivo, presiona **"✏️ Cambiar Motivo"**.'
              ],
              ['✏️ Cambiar Motivo', '❌ Cancelar']
            );
          } else if (existing.status === 'pendiente') {
            draft.selectedDate = selectedDate;
            draft.reason = existing.reason;
            draft.documentUrl = existing.documentUrl;

            if (documentUrl) {
              draft.documentUrl = documentUrl;
              draft.fileName = fileName;
              return await this.finalizeJustificationRegistration(phone, student, draft, fileName, students.length > 1);
            }

            draft.step = 'AWAIT_ATTACHMENT_CONFIRMATION';
            return buildResponse(
              [
                `ℹ️ Ya existe una solicitud *PENDIENTE* para el día *${this.formatDateFriendly(selectedDate)}* en revisión por el docente.`,
                `• **Motivo actual**: "${existing.reason}"\n• **Evidencia**: ${existing.documentUrl ? '📎 Ya contiene documento adjunto' : '⚠️ No se adjuntó documento aún'}`,
                '📎 Para adjuntar o actualizar el descanso médico en PDF o foto, presiona el botón de **clip** 📎 en la parte inferior.\n\nO si deseas modificar el motivo, presiona **"✏️ Cambiar Motivo"**.'
              ],
              ['✏️ Cambiar Motivo', '❌ Cancelar']
            );
          }
        }

        draft.selectedDate = selectedDate;

        // ¿El usuario incluyó el motivo en este mismo mensaje? (ej: "el viernes porque tuvo fiebre")
        const rawExtractedReason = this.extractReasonFromText(message);
        if (rawExtractedReason) {
          const { cleanReason, hasAttachmentIntent } = this.cleanReasonText(rawExtractedReason);
          draft.reason = cleanReason;

          if (documentUrl) {
            draft.documentUrl = documentUrl;
            draft.fileName = fileName;
            return await this.finalizeJustificationRegistration(phone, student, draft, fileName, students.length > 1);
          }

          draft.step = 'AWAIT_ATTACHMENT_CONFIRMATION';

          if (hasAttachmentIntent) {
            return buildResponse(
              [
                `📝 *Datos Registrados*:`,
                `• *Fecha*: ${this.formatDateFriendly(selectedDate)}\n• *Motivo*: "${cleanReason}"\n• *Estudiante*: ${student.firstName} ${student.lastName}`,
                '📎 ¡Perfecto! Presiona el botón de **clip** 📎 en la parte inferior para seleccionar y enviar el PDF o foto de su descanso médico ahora.',
                '(O presiona **"Enviar sin documento"** si deseas enviar solo en texto).'
              ],
              ['🔴 Enviar sin documento', '❌ Cancelar']
            );
          }

          return buildResponse(
            [
              `📝 *Datos Registrados*:`,
              `• *Fecha*: ${this.formatDateFriendly(selectedDate)}\n• *Motivo*: "${cleanReason}"\n• *Estudiante*: ${student.firstName} ${student.lastName}`,
              '¿Deseas adjuntar alguna receta médica o evidencia fotográfica/PDF antes de enviar la solicitud al colegio?\n\n📎 Usa el botón de **clip** o presiona **"Enviar sin documento"**.'
            ],
            ['🔴 Enviar sin documento', '❌ Cancelar']
          );
        }

        // Si ya tenía motivo guardado previamente
        if (draft.reason) {
          draft.step = 'AWAIT_ATTACHMENT_CONFIRMATION';
          return buildResponse(
            [
              `📝 *Datos Registrados*:`,
              `• *Fecha*: ${this.formatDateFriendly(selectedDate)}\n• *Motivo*: "${draft.reason}"\n• *Estudiante*: ${student.firstName} ${student.lastName}`,
              '¿Deseas adjuntar alguna constancia médica o foto de descanso médico en PDF?\n\n📎 Presiona el botón de **clip** o presiona **"Enviar sin documento"**.'
            ],
            ['🔴 Enviar sin documento', '❌ Cancelar']
          );
        }

        // Si no incluyó el motivo, solicitarlo amigablemente
        draft.step = 'AWAIT_REASON';
        return buildResponse(
          [
            `Entendido. Seleccionamos el día *${this.formatDateFriendly(selectedDate)}* para *${student.firstName} ${student.lastName}*.`,
            'Por favor coméntame la **razón o motivo** de la inasistencia (ej. cita médica, descanso por salud, emergencia familiar):'
          ],
          ['Cita médica presencial', 'Problema de salud / Descanso', 'Asunto de fuerza mayor', '❌ Cancelar']
        );
      }

      // PASO 1.2: EL PADRE INGRESA EL MOTIVO O CORRIGE DATOS CONVERSACIONALMENTE
      else if (draft.step === 'AWAIT_REASON') {
        resolvedIntent = 'justification_flow_reason';

        // 1. ¿El usuario está corrigiendo la fecha a mitad de la conversación?
        const possibleNewDate = this.parseDateSelection(cleanMessage, draft.candidateDates);
        const isDateCorrection = possibleNewDate && (
          matchesAny(cleanMessage, ['me equivoque', 'me equivoqué', 'cambiar fecha', 'no era', 'era el', 'era para', 'corregir fecha', 'otro dia', 'otro día', 'quise decir']) ||
          possibleNewDate !== draft.selectedDate
        );

        if (isDateCorrection && possibleNewDate) {
          const att = await AttendanceRepository.findByStudentAndDate(student.id, possibleNewDate);
          if (att && att.status === 'presente') {
            return buildResponse(
              [
                `ℹ️ *Asistencia Regular*: El día *${this.formatDateFriendly(possibleNewDate)}* *${student.firstName}* estuvo marcado como *PRESENTE* (asistencia regular).`,
                'Por favor indica una fecha en la que sí haya faltado o registrado tardanza:'
              ],
              [...draft.candidateDates.slice(0, 3), '❌ Cancelar']
            );
          }
          draft.selectedDate = possibleNewDate;
          return buildResponse(
            [
              `🔄 ¡Listo! Corregí la fecha al *${this.formatDateFriendly(possibleNewDate)}* para *${student.firstName}*.`,
              'Ahora coméntame el **motivo o razón** de la inasistencia:'
            ],
            ['Cita médica presencial', 'Descanso médico por salud', 'Emergencia familiar', '❌ Cancelar']
          );
        }

        // 2. ¿El usuario menciona a otro de sus hijos para corregir?
        if (students.length > 1 && (matchedStudentByName || isSwitchChild)) {
          const targetStudent = matchedStudentByName || students.find(s => s.id !== student.id) || student;
          session.activeStudentId = targetStudent.id;
          draft.studentId = targetStudent.id;
          draft.studentName = targetStudent.firstName;
          return buildResponse(
            [
              `🔄 ¡Comprendido! Cambiamos el registro a *${targetStudent.firstName} ${targetStudent.lastName}*.`,
              `¿Cuál fue el motivo de la inasistencia de *${targetStudent.firstName}* para el día *${this.formatDateFriendly(draft.selectedDate || '')}*?`
            ],
            ['Cita médica presencial', 'Descanso médico por salud', 'Emergencia familiar', '❌ Cancelar']
          );
        }

        if (!message || message.trim().length < 3) {
          return buildResponse([
            'Por favor ingresa un motivo detallado de la inasistencia (ej. "Tenía fiebre y fue al médico").'
          ]);
        }

        // Limpieza inteligente del motivo: remueve frases de adjuntos como "quiero adjuntar un pdf..."
        const { cleanReason, hasAttachmentIntent } = this.cleanReasonText(message);
        draft.reason = cleanReason;

        // Si el padre ya adjuntó un documento en este mismo mensaje, guardar inmediatamente
        if (documentUrl) {
          draft.documentUrl = documentUrl;
          draft.fileName = fileName;
          return await this.finalizeJustificationRegistration(phone, student, draft, fileName, students.length > 1);
        }

        draft.step = 'AWAIT_ATTACHMENT_CONFIRMATION';

        if (hasAttachmentIntent) {
          return buildResponse(
            [
              `📝 *Motivo registrado*: "${draft.reason}" para el *${this.formatDateFriendly(draft.selectedDate || '')}*.`,
              '📎 ¡Perfecto! Presiona el botón de **clip** 📎 en la parte inferior para seleccionar y enviar el PDF o foto de su descanso médico ahora.',
              'Si prefieres enviarlo solo en texto sin adjuntar el archivo, presiona **"Enviar sin documento"**.'
            ],
            ['🔴 Enviar sin documento', '❌ Cancelar']
          );
        }

        // De lo contrario, preguntar amigablemente si desea adjuntar evidencia antes de guardar
        return buildResponse(
          [
            `📝 *Motivo registrado*: "${draft.reason}" para el *${this.formatDateFriendly(draft.selectedDate || '')}*.`,
            '¿Deseas adjuntar algún documento o fotografía de evidencia (receta o certificado médico) antes de enviar la solicitud?\n\n📎 Utiliza el botón de **clip** para adjuntar tu imagen o PDF ahora.\n🔴 O presiona **"Enviar sin documento"** para enviar solo en texto.'
          ],
          ['🔴 Enviar sin documento', '❌ Cancelar']
        );
      }

      // PASO 1.3: PREGUNTA DE DOCUMENTO Y REGISTRO FINAL (CON CAPACIDAD DE CORRECCIÓN)
      else if (draft.step === 'AWAIT_ATTACHMENT_CONFIRMATION') {
        resolvedIntent = 'justification_flow_finalize';

        // 1. ¿El usuario expresa por texto intención de adjuntar el archivo?
        const isAttachmentIntentText = matchesAny(cleanMessage, [
          'adjuntar', 'voy a adjuntar', 'quiero adjuntar', 'te voy a adjuntar', 'subir', 'voy a subir',
          'mandar el pdf', 'enviar el pdf', 'adjunto el pdf', 'descanso medico', 'descanso médico', 'receta'
        ]);

        if (isAttachmentIntentText && !documentUrl && !matchesAny(cleanMessage, ['sin documento', 'sin archivo', 'no'])) {
          return buildResponse(
            [
              `📎 ¡Entendido! Para adjuntar el comprobante o descanso médico a la justificación de *${student.firstName}*, presiona el botón de **clip** 📎 en la parte inferior.`,
              'Selecciona tu archivo PDF o imagen y se enviará automáticamente con la solicitud.',
              'Si prefieres no adjuntarlo y enviar solo el texto, presiona **"Enviar sin documento"**.'
            ],
            ['🔴 Enviar sin documento', '❌ Cancelar']
          );
        }

        // 2. ¿El usuario quiere corregir el motivo aquí?
        const isReasonCorrection = matchesAny(cleanMessage, [
          'cambiar motivo', 'corregir motivo', 'el motivo es', 'en realidad fue', 'quise decir',
          'me equivoque en el motivo', 'me equivoqué en el motivo', 'no fue por eso'
        ]);

        if (isReasonCorrection) {
          const rawNew = message.replace(/(?:cambiar motivo|corregir motivo|el motivo es|en realidad fue|quise decir|me equivoque en el motivo|me equivoqu[eé] en el motivo|no fue por eso)\s*:?/i, '').trim();
          const { cleanReason } = this.cleanReasonText(rawNew);
          if (cleanReason.length >= 3) {
            draft.reason = cleanReason;
            return buildResponse(
              [
                `🔄 ¡Actualizado! He corregido el motivo a: *"${draft.reason}"*.`,
                '📎 Si tienes la receta o constancia médica, puedes adjuntarla con el botón de clip, o presionar **"Enviar sin documento"** para finalizar.'
              ],
              ['🔴 Enviar sin documento', '❌ Cancelar']
            );
          }
        }

        // 3. ¿El usuario quiere corregir la fecha aquí?
        const correctedDate = this.parseDateSelection(cleanMessage, draft.candidateDates);
        if (correctedDate && matchesAny(cleanMessage, ['me equivoque', 'me equivoqué', 'cambiar fecha', 'no era', 'era el', 'era para', 'corregir'])) {
          const att = await AttendanceRepository.findByStudentAndDate(student.id, correctedDate);
          if (att && att.status === 'presente') {
            return buildResponse(
              [
                `ℹ️ *Asistencia Regular*: El día *${this.formatDateFriendly(correctedDate)}* *${student.firstName}* estuvo marcado como *PRESENTE*.`,
                'Por favor indica una fecha en la que sí haya faltado:'
              ],
              [...draft.candidateDates.slice(0, 3), '❌ Cancelar']
            );
          }
          draft.selectedDate = correctedDate;
          return buildResponse(
            [
              `🔄 ¡Listo! Corregí la fecha a *${this.formatDateFriendly(correctedDate)}*.`,
              `El motivo se mantiene como: *"${draft.reason}"*.`,
              '¿Deseas adjuntar algún documento de sustento antes de enviar?'
            ],
            ['🔴 Enviar sin documento', '❌ Cancelar']
          );
        }

        if (documentUrl) {
          draft.documentUrl = documentUrl;
          draft.fileName = fileName;
        } else if (cleanMessage.includes('no') || cleanMessage.includes('sin') || cleanMessage.includes('confirmar') || cleanMessage.includes('ok') || cleanMessage.includes('enviar') || cleanMessage.includes('listo')) {
          draft.documentUrl = undefined;
        } else {
          return buildResponse(
            [
              `Actualmente el motivo registrado es: *"${draft.reason}"* para *${this.formatDateFriendly(draft.selectedDate || '')}*.`,
              '📎 Para adjuntar un documento pulsa el botón de **clip**.\n🔴 O para enviar la justificación sin documento presiona el botón abajo:'
            ],
            ['🔴 Enviar sin documento', '❌ Cancelar']
          );
        }

        return await this.finalizeJustificationRegistration(phone, student, draft, fileName, students.length > 1);
      }
    }

    // =========================================================================
    // ETAPA 2: INTENCIONES GENERALES Y CONSULTAS CONVERSACIONALES
    // =========================================================================

    // Detección de clics en botones de acción exacta predeterminados
    const isExactActionButton = [
      '📋 ver asistencias', 'ver asistencias',
      '📝 justificar inasistencia', 'justificar inasistencia', 'nueva justificación',
      '📌 estado de solicitudes', 'estado de solicitudes', 'mis justificaciones',
      '🔴 enviar sin documento', 'enviar sin documento',
      '❌ cancelar', 'cancelar',
      '🔄 cambiar de hijo', 'cambiar de hijo', 'cambiar hijo', 'otro hijo'
    ].includes(cleanMessage);

    // 1. SI GEMINI ESTÁ DISPONIBLE Y EL USUARIO ESCRIBIÓ UN MENSAJE CONVERSACIONAL (NO BOTÓN FIJO)
    if (geminiService.isAvailable() && !isExactActionButton && !documentUrl) {
      try {
        const recentAtt = await AttendanceRepository.find({
          where: { student: { id: student.id } },
          order: { date: 'DESC' },
          take: 5
        });

        const justificationRepo = AppDataSource.getRepository('JUSTIFICACIONES');
        const recentJust: any[] = await justificationRepo.find({
          where: { student: { id: student.id } },
          order: { registeredAt: 'DESC' },
          take: 5
        });

        const candidateAbsenceDates = recentAtt
          .filter(a => a.status === 'ausente' || a.status === 'tarde')
          .map(a => a.date);

        const geminiResp = await geminiService.generateChatResponse(message, {
          studentFirstName: student.firstName,
          courseName: student.course?.name || 'Secundaria',
          recentAttendances: recentAtt.map(a => ({
            date: a.date,
            status: a.status,
            checkInTime: a.checkInTime,
            reason: a.justificationReason
          })),
          recentJustifications: recentJust.map(j => ({
            date: j.absenceDate,
            status: j.status,
            reason: j.reason
          })),
          candidateAbsenceDates,
          siblings: students.length > 1 ? students.filter(s => s.id !== student.id).map(s => s.firstName) : [],
          currentStep: session.draft?.step,
          draftDate: session.draft?.selectedDate,
          draftReason: session.draft?.reason
        });

        if (geminiResp && geminiResp.bubbles && geminiResp.bubbles.length > 0) {
          resolvedIntent = `gemini_${geminiResp.intent || 'conversational'}`;

          // Si Gemini detectó intención clara de justificar y extrajo fecha
          if (geminiResp.intent === 'justificar' && candidateAbsenceDates.length > 0) {
            const detectedDate = geminiResp.extractedDate || this.parseDateSelection(cleanMessage, candidateAbsenceDates);
            const detectedReason = geminiResp.extractedReason || this.extractReasonFromText(message);

            if (detectedDate) {
              session.draft = {
                step: detectedReason ? 'AWAIT_ATTACHMENT_CONFIRMATION' : 'AWAIT_REASON',
                studentId: student.id,
                studentName: student.firstName,
                candidateDates: candidateAbsenceDates,
                selectedDate: detectedDate,
                reason: detectedReason || undefined
              };
            }
          }

          const finalResponse = buildResponse(geminiResp.bubbles, geminiResp.quickReplies);

          try {
            const interactionRepository = AppDataSource.getRepository(ChatbotInteraction);
            const interaction = interactionRepository.create({
              parentPhone: phone,
              messageReceived: message,
              messageSent: finalResponse.reply,
              resolvedIntent,
            });
            await interactionRepository.save(interaction);
          } catch (_) {}

          return finalResponse;
        }
      } catch (geminiMainErr: any) {
        console.warn('[ChatbotService] Error en procesamiento conversacional con Gemini:', geminiMainErr.message);
      }
    }

    // 2. MOTOR DETERMINISTA LOCAL (FALLBACK O ACCIONES DE BOTÓN FIJO)
    // A) DETECCIÓN DE SALUDO / MENÚ INICIAL
    const isGreeting = matchesAny(cleanMessage, [
      'hola', 'buenas', 'buenos dias', 'buenos días', 'buenas tardes', 'buenas noches',
      'q tal', 'que tal', 'saludos', 'hi', 'hello', 'buen dia', 'buen día', 'hey',
      'inicio', 'empezar', 'menu', 'menú', 'opciones', 'ayuda'
    ]);

    // B) CONSULTAR ASISTENCIA DE SU HIJO
    const isAttendanceQuery = matchesAny(cleanMessage, [
      'asistencia', 'asistio', 'asistió', 'falta', 'faltas', 'inasistencia', 'inasistencias',
      'reporte', 'tardanza', 'tardanzas', 'llego', 'llegó', 'como va', 'cómo va',
      'ver asistencia', 'asistencias', 'consultar', 'historial'
    ]);

    // C) JUSTIFICAR INASISTENCIA
    const isJustificationQuery = matchesAny(cleanMessage, [
      'justificar', 'justifico', 'justifica', 'justificacion', 'justificación',
      'quisiera justificar', 'enviar justificacion', 'mandar justificacion',
      'tengo una falta', 'falto', 'faltó', 'enfermo', 'enferma', 'salud',
      'medico', 'médico', 'cita medica', 'cita médica', 'permiso', 'no pudo ir',
      'no asistio', 'no asistió', 'presentar justificativo', 'justificante'
    ]);

    // D) CONSULTAR ESTADO DE JUSTIFICACIONES
    const isStatusQuery = matchesAny(cleanMessage, [
      'estado', 'mis justificaciones', 'revisar', 'aprobado', 'rechazado',
      'como va mi justificacion', 'cómo va mi justificación', 'ya revisaron',
      'ver estado', 'progreso', 'solicitudes', 'mis solicitudes', 'estatus'
    ]);

    let response: ChatbotResponse = buildResponse([]);

    if (isAttendanceQuery && !isJustificationQuery) {
      resolvedIntent = 'check_attendance';
      const attendances = await AttendanceRepository.find({
        where: { student: { id: student.id } },
        order: { date: 'DESC' },
        take: 5,
      });

      if (attendances.length === 0) {
        const quicks = ['🏠 Menú Principal'];
        if (students.length > 1) quicks.unshift('🔄 Cambiar de Hijo');
        response = buildResponse(
          [
            `ℹ️ *Sin reporte de asistencias*: Su hijo(a) *${student.firstName} ${student.lastName}* (${student.course?.name || 'Secundaria'}) aún no tiene reporte de asistencias registrado en el sistema escolar.`,
            'En cuanto el docente tome lista en el aula o se registre el código QR escolar, podrás consultarlo aquí en tiempo real.'
          ],
          quicks
        );
      } else {
        const list = attendances
          .map((a) => {
            const icon = a.status === 'presente' ? '✅' : a.status === 'tarde' ? '🟡' : a.status === 'justificado' ? '🔵' : '❌';
            return `• *${this.formatDateFriendly(a.date)}*: ${icon} *${a.status.toUpperCase()}*${a.checkInTime ? ` (${a.checkInTime})` : ''}${a.justificationReason ? ` — _${a.justificationReason}_` : ''}`;
          })
          .join('\n');

        const quicks = ['📝 Justificar Inasistencia', '📌 Estado de Solicitudes', '🏠 Menú Principal'];
        if (students.length > 1) quicks.push('🔄 Cambiar de Hijo');
        response = buildResponse(
          [
            `📋 *Reporte Reciente de Asistencia — ${student.firstName} ${student.lastName}* (${student.course?.name || 'Secundaria'}):`,
            list,
            '💡 Si deseas justificar alguna inasistencia o tardanza, presiona el botón sugerido o escribe *"Justificar"*.'
          ],
          quicks
        );
      }
    }
    else if (isStatusQuery) {
      resolvedIntent = 'check_justification_status';
      const justificationRepo = AppDataSource.getRepository('JUSTIFICACIONES');
      const justifications: any[] = await justificationRepo.find({
        where: { student: { id: student.id } },
        order: { registeredAt: 'DESC' },
        take: 5
      });

      if (justifications.length === 0) {
        const quicks = ['📝 Justificar Inasistencia', '📋 Ver Asistencias'];
        if (students.length > 1) quicks.push('🔄 Cambiar de Hijo');
        response = buildResponse(
          [
            `Estimado apoderado, usted no tiene solicitudes de justificación registradas para *${student.firstName} ${student.lastName}*.`,
            'Si desea registrar una nueva justificación, seleccione el botón a continuación.'
          ],
          quicks
        );
      } else {
        const list = justifications
          .map((j) => {
            const badge = j.status === 'aprobado' ? '✅ APROBADO' : j.status === 'rechazado' ? '❌ RECHAZADO' : '⏳ PENDIENTE DE REVISIÓN';
            return `• *Fecha: ${this.formatDateFriendly(j.absenceDate)}* | ${badge}\n  Motivo: ${j.reason}${j.documentUrl ? ' 📎 (Con evidencia adjunta)' : ''}`;
          })
          .join('\n\n');

        const quicks = ['📋 Ver Asistencias', '📝 Nueva Justificación', '🏠 Menú Principal'];
        if (students.length > 1) quicks.push('🔄 Cambiar de Hijo');
        response = buildResponse(
          [
            `📌 *Estado de Solicitudes de Justificación de ${student.firstName}*:`,
            list,
            'Nota: Las solicitudes en estado *PENDIENTE* están siendo revisadas por la plana docente. Al ser aprobadas, la asistencia se actualizará automáticamente.'
          ],
          quicks
        );
      }
    }
    else if (isJustificationQuery) {
      resolvedIntent = 'start_justification_flow';

      // 1. Buscar asistencias del estudiante
      const attendances = await AttendanceRepository.find({
        where: { student: { id: student.id } },
        order: { date: 'DESC' },
        take: 10
      });

      // 2. Buscar justificaciones existentes para excluir las aprobadas
      const justificationRepo = AppDataSource.getRepository('JUSTIFICACIONES');
      const existingJustifications: any[] = await justificationRepo.find({
        where: { student: { id: student.id } }
      });
      const approvedDates = new Set(existingJustifications.filter(j => j.status === 'aprobado').map(j => j.absenceDate));

      // Filtrar fechas que sean ausentes o tardes no aprobadas aún
      const candidateDates: string[] = attendances
        .filter(a => (a.status === 'ausente' || a.status === 'tarde') && !approvedDates.has(a.date))
        .map(a => a.date);

      // Verificamos si en la frase inicial el padre YA dijo la fecha y/o el motivo
      const detectedDate = this.parseDateSelection(cleanMessage, candidateDates);
      const rawReason = this.extractReasonFromText(message);
      const { cleanReason: detectedReason, hasAttachmentIntent } = this.cleanReasonText(rawReason || '');

      // VALIDAR ASISTENCIA REGULAR: Si el usuario especificó una fecha en la que estuvo PRESENTE
      if (detectedDate) {
        const att = await AttendanceRepository.findByStudentAndDate(student.id, detectedDate);
        if (att && att.status === 'presente') {
          const actualAbsences = await AttendanceRepository.find({
            where: [
              { student: { id: student.id }, status: 'ausente' },
              { student: { id: student.id }, status: 'tarde' }
            ],
            order: { date: 'DESC' },
            take: 5
          });

          if (actualAbsences.length > 0) {
            session.draft = {
              step: 'AWAIT_DATE_SELECTION',
              studentId: student.id,
              studentName: student.firstName,
              candidateDates: actualAbsences.map(a => a.date)
            };
            const missedList = actualAbsences.map((a, i) => `${i + 1}️⃣ *${this.formatDateFriendly(a.date)}* (${a.status.toUpperCase()})`).join('\n');
            const quicks = [...actualAbsences.map(a => a.date), '❌ Cancelar'];
            if (students.length > 1) quicks.unshift('🔄 Era para otro hijo');
            return buildResponse(
              [
                `ℹ️ *Asistencia Regular*: El estudiante *${student.firstName}* cuenta con asistencia marcada como *PRESENTE (Asistencia Regular)* el día *${this.formatDateFriendly(detectedDate)}*${att.checkInTime ? ` (${att.checkInTime})` : ''}.`,
                `No se requiere justificación para ese día porque el menor asistió puntualmente a clases. Por favor especifique otra fecha en la que sí haya faltado:\n\n${missedList}`,
                `${students.length > 1 ? '💡 _Si la justificación era para otro de sus hijos, presiona "Era para otro hijo"._' : 'Por favor elija una fecha con inasistencia:'}`
              ],
              quicks
            );
          } else {
            const quicks = ['📋 Ver Asistencias', '🏠 Menú Principal'];
            if (students.length > 1) quicks.unshift('🔄 Cambiar de Hijo');
            return buildResponse(
              [
                `ℹ️ *Asistencia Regular*: El estudiante *${student.firstName} ${student.lastName}* cuenta con asistencia registrada como *PRESENTE* el día *${this.formatDateFriendly(detectedDate)}*.`,
                `Actualmente *${student.firstName}* mantiene un registro de *ASISTENCIA REGULAR* y no tiene inasistencias ni tardanzas pendientes de justificar.`,
                `${students.length > 1 ? '💡 ¿Quizás la justificación era para otro de sus hijos matriculados? Puede seleccionarlo a continuación:' : 'Si considera que hubo un error en la toma de lista, comuníquese con secretaría del colegio.'}`
              ],
              quicks
            );
          }
        }

        // 2. VERIFICAR SI YA EXISTE UNA JUSTIFICACIÓN PREVIA PARA ESA FECHA
        const existingJust: any = await justificationRepo.findOne({
          where: { student: { id: student.id }, absenceDate: detectedDate }
        });

        if (existingJust) {
          if (existingJust.status === 'aprobado') {
            const quicks = ['📋 Ver Asistencias', '📌 Estado de Solicitudes'];
            if (students.length > 1) quicks.unshift('🔄 Cambiar de Hijo');
            return buildResponse(
              [
                `✅ *Atención*: La inasistencia del día *${this.formatDateFriendly(detectedDate)}* para *${student.firstName}* ya se encuentra *APROBADA* en el sistema.`,
                'No requiere ninguna acción adicional. ¡Muchas gracias!'
              ],
              quicks
            );
          } else if (existingJust.status === 'pendiente') {
            session.draft = {
              step: 'AWAIT_ATTACHMENT_CONFIRMATION',
              studentId: student.id,
              studentName: student.firstName,
              candidateDates,
              selectedDate: detectedDate,
              reason: detectedReason || existingJust.reason,
              documentUrl: existingJust.documentUrl
            };

            if (documentUrl) {
              session.draft.documentUrl = documentUrl;
              session.draft.fileName = fileName;
              return await this.finalizeJustificationRegistration(phone, student, session.draft, fileName, students.length > 1);
            }

            return buildResponse(
              [
                `ℹ️ Ya se encuentra en revisión una solicitud *PENDIENTE* para el día *${this.formatDateFriendly(detectedDate)}*.`,
                `• **Motivo actual**: "${existingJust.reason}"\n• **Evidencia**: ${existingJust.documentUrl ? '📎 Ya contiene archivo adjunto' : '⚠️ Pendiente de adjuntar archivo'}`,
                '📎 Para anexar o actualizar el descanso médico en PDF o foto, presiona el botón de **clip** 📎 en la parte inferior.\n\nO si deseas redactar un nuevo motivo, presiona **"✏️ Cambiar Motivo"**.'
              ],
              ['✏️ Cambiar Motivo', '❌ Cancelar']
            );
          } else if (existingJust.status === 'rechazado') {
            session.draft = {
              step: 'AWAIT_ATTACHMENT_CONFIRMATION',
              studentId: student.id,
              studentName: student.firstName,
              candidateDates,
              selectedDate: detectedDate,
              reason: detectedReason || existingJust.reason
            };

            if (documentUrl) {
              session.draft.documentUrl = documentUrl;
              session.draft.fileName = fileName;
              return await this.finalizeJustificationRegistration(phone, student, session.draft, fileName, students.length > 1);
            }

            return buildResponse(
              [
                `ℹ️ La solicitud del día *${this.formatDateFriendly(detectedDate)}* fue *RECHAZADA* anteriormente por falta de sustento médico.`,
                `• **Motivo registrado**: "${existingJust.reason}"`,
                '📎 Por favor adjunta la constancia o descanso médico con el botón de **clip** 📎 para subsanar y reenviarla al docente.\n\nO si deseas redactar un nuevo motivo, presiona **"✏️ Cambiar Motivo"**.'
              ],
              ['✏️ Cambiar Motivo', '❌ Cancelar']
            );
          }
        }
      }

      if (detectedDate && detectedReason) {
        // ¡El usuario dio la fecha y el motivo en una sola frase conversacional!
        session.draft = {
          step: 'AWAIT_ATTACHMENT_CONFIRMATION',
          studentId: student.id,
          studentName: student.firstName,
          candidateDates,
          selectedDate: detectedDate,
          reason: detectedReason
        };

        if (documentUrl) {
          session.draft.documentUrl = documentUrl;
          session.draft.fileName = fileName;
          return await this.finalizeJustificationRegistration(phone, student, session.draft, fileName, students.length > 1);
        }

        if (hasAttachmentIntent) {
          return buildResponse(
            [
              `¡Perfecto! Entiendo que deseas justificar a *${student.firstName}* para el *${this.formatDateFriendly(detectedDate)}* por motivo de: *"${detectedReason}"*.`,
              '📎 Como mencionas que deseas adjuntar el descanso médico o comprobante, pulsa el botón de **clip** 📎 en la parte inferior para seleccionarlo y enviarlo ahora.',
              '(O si prefieres enviar la solicitud solo en texto, presiona **"Enviar sin documento"**).'
            ],
            ['🔴 Enviar sin documento', '❌ Cancelar']
          );
        }

        return buildResponse(
          [
            `¡Perfecto! Entiendo que deseas justificar a *${student.firstName}* para el *${this.formatDateFriendly(detectedDate)}* por motivo de: *"${detectedReason}"*.`,
            '¿Deseas adjuntar alguna receta médica o documento de sustento antes de enviar la solicitud al colegio?\n\n📎 Puedes adjuntarlo con el botón de **clip** o presionar **"Enviar sin documento"**.'
          ],
          ['🔴 Enviar sin documento', '❌ Cancelar']
        );
      } else if (detectedDate) {
        session.draft = {
          step: 'AWAIT_REASON',
          studentId: student.id,
          studentName: student.firstName,
          candidateDates,
          selectedDate: detectedDate
        };

        return buildResponse(
          [
            `Entendido. Tomo nota para el día *${this.formatDateFriendly(detectedDate)}* de *${student.firstName}*.`,
            'Por favor coméntame el **motivo o razón** de la inasistencia (ej. cita médica, descanso por salud, emergencia familiar):'
          ],
          ['Cita médica presencial', 'Problema de salud / Descanso', 'Asunto de fuerza mayor', '❌ Cancelar']
        );
      }

      // Si el estudiante NO cuenta con ningún registro de asistencia aún (alumno nuevo o sin lista tomada)
      if (attendances.length === 0) {
        const quicks = ['🏠 Menú Principal'];
        if (students.length > 1) quicks.unshift('🔄 Cambiar de Hijo');
        response = buildResponse(
          [
            `ℹ️ *Sin reporte de asistencias*: Su hijo(a) *${student.firstName} ${student.lastName}* aún no tiene reporte de asistencias registrado en el sistema escolar.`,
            `Al no contar con inasistencias ni faltas registradas por el docente, no requiere presentar justificaciones en este momento.${students.length > 1 ? '\n\n💡 ¿Deseas consultar o justificar para otro de tus hijos matriculados?' : ''}`
          ],
          quicks
        );
      }
      // Si el estudiante SÍ tiene asistencias y todas están 'presente' (Asistencia Regular)
      else if (candidateDates.length === 0) {
        const quicks = ['📋 Ver Asistencias', '📌 Estado de Solicitudes'];
        if (students.length > 1) quicks.unshift('🔄 Cambiar de Hijo');
        response = buildResponse(
          [
            `ℹ️ *Asistencia Regular*: Estimado apoderado, su hijo(a) *${student.firstName} ${student.lastName}* cuenta con un historial de *ASISTENCIA REGULAR* (100% de asistencias puntuales registradas como PRESENTE en el sistema).`,
            `No registra inasistencias ni faltas pendientes por justificar.${students.length > 1 ? '\n\n💡 Si la justificación que deseaba realizar era para otro de sus hijos matriculados, presione "Cambiar de Hijo":' : ''}`
          ],
          quicks
        );
      } else {
        // Iniciar sesión interactiva de justificación
        session.draft = {
          step: 'AWAIT_DATE_SELECTION',
          studentId: student.id,
          studentName: student.firstName,
          candidateDates,
        };

        const dateList = candidateDates.map((d, index) => `${index + 1}️⃣ *${this.formatDateFriendly(d)}*`).join('\n');

        response = buildResponse(
          [
            `📋 *Proceso de Justificación — ${student.firstName} ${student.lastName}*`,
            `Por favor selecciona o escribe la fecha de inasistencia que deseas justificar:\n\n${dateList}`,
            '💡 Puedes tocar directamente uno de los botones sugeridos o escribir el día (ej. *"el viernes"*, *"ayer"* o *"opción 1"*):'
          ],
          [...candidateDates.slice(0, 3), '❌ Cancelar']
        );
      }
    }
    // E) RECEPCIÓN DIRECTA DE DOCUMENTO / ARCHIVO SIN TEXTO
    else if (documentUrl) {
      resolvedIntent = 'document_upload_direct';
      const justificationRepo = AppDataSource.getRepository('JUSTIFICACIONES');
      const pendingJustification: any = await justificationRepo.findOne({
        where: { student: { id: student.id }, status: 'pendiente' },
        order: { registeredAt: 'DESC' }
      });

      if (pendingJustification) {
        pendingJustification.documentUrl = documentUrl;
        pendingJustification.registeredAt = new Date();
        await justificationRepo.save(pendingJustification);

        const quicks = ['📌 Estado de Solicitudes', '📋 Ver Asistencias', '🏠 Menú Principal'];
        if (students.length > 1) quicks.push('🔄 Cambiar de Hijo');
        return buildResponse(
          [
            `📎 *Documento recibido*: ${fileName ? `"${fileName}"` : 'Evidencia médica'}.`,
            `✓ Se ha vinculado exitosamente a tu solicitud *PENDIENTE* del día *${this.formatDateFriendly(pendingJustification.absenceDate)}* (Motivo: "${pendingJustification.reason}").`,
            '⏳ El docente ya puede visualizar tu documento adjunto para su aprobación.'
          ],
          quicks
        );
      }

      const quicks = ['📝 Justificar Inasistencia', '📋 Ver Asistencias'];
      if (students.length > 1) quicks.push('🔄 Cambiar de Hijo');
      response = buildResponse(
        [
          `📎 He recibido tu documento adjunto${fileName ? ` (*${fileName}*)` : ''}.`,
          `Para vincular este documento a una justificación de *${student.firstName}*, por favor presiona *"Justificar Inasistencia"*.`
        ],
        quicks
      );
    }
    // F) RESPUESTA INTELIGENTE CON GEMINI 1.5 FLASH (CON DATOS RESTRINGIDOS) O MENÚ GENERAL
    else {
      let geminiHandled = false;

      if (geminiService.isAvailable()) {
        try {
          const recentAtt = await AttendanceRepository.find({
            where: { student: { id: student.id } },
            order: { date: 'DESC' },
            take: 5
          });

          const justificationRepo = AppDataSource.getRepository('JUSTIFICACIONES');
          const recentJust: any[] = await justificationRepo.find({
            where: { student: { id: student.id } },
            order: { registeredAt: 'DESC' },
            take: 5
          });

          const candidateAbsenceDates = recentAtt
            .filter(a => a.status === 'ausente' || a.status === 'tarde')
            .map(a => a.date);

          const geminiResp = await geminiService.generateChatResponse(message, {
            studentFirstName: student.firstName,
            courseName: student.course?.name || 'Secundaria',
            recentAttendances: recentAtt.map(a => ({
              date: a.date,
              status: a.status,
              checkInTime: a.checkInTime,
              reason: a.justificationReason
            })),
            recentJustifications: recentJust.map(j => ({
              date: j.absenceDate,
              status: j.status,
              reason: j.reason
            })),
            candidateAbsenceDates,
            siblings: students.length > 1 ? students.filter(s => s.id !== student.id).map(s => s.firstName) : [],
            currentStep: session.draft?.step,
            draftDate: session.draft?.selectedDate,
            draftReason: session.draft?.reason
          });

          if (geminiResp && geminiResp.bubbles && geminiResp.bubbles.length > 0) {
            resolvedIntent = `gemini_${geminiResp.intent || 'conversational'}`;

            // Si el apoderado expresó intención de justificar en su mensaje conversacional
            if (geminiResp.intent === 'justificar' && candidateAbsenceDates.length > 0) {
              const detectedDate = geminiResp.extractedDate || this.parseDateSelection(cleanMessage, candidateAbsenceDates);
              const detectedReason = geminiResp.extractedReason || this.extractReasonFromText(message);

              if (detectedDate) {
                session.draft = {
                  step: detectedReason ? 'AWAIT_ATTACHMENT_CONFIRMATION' : 'AWAIT_REASON',
                  studentId: student.id,
                  studentName: student.firstName,
                  candidateDates: candidateAbsenceDates,
                  selectedDate: detectedDate,
                  reason: detectedReason || undefined
                };
              }
            }

            response = buildResponse(geminiResp.bubbles, geminiResp.quickReplies);
            geminiHandled = true;
          }
        } catch (geminiErr: any) {
          console.warn('[ChatbotService] Error en procesamiento con Gemini:', geminiErr.message);
        }
      }

      if (!geminiHandled) {
        resolvedIntent = 'menu';
        const quicks = ['📋 Ver Asistencias', '📝 Justificar Inasistencia', '📌 Estado de Solicitudes'];
        if (students.length > 1) quicks.push('🔄 Cambiar de Hijo');
        response = buildResponse(
          [
            `👋 ¡Hola! Bienvenido al *Asistente Virtual EduAsistencia* para Padres y Apoderados.`,
            `Estoy configurado para atender consultas de *${student.firstName} ${student.lastName}* (${student.course?.name || 'Secundaria'}).`,
            '¿Qué deseas consultar hoy? Elige una opción rápida o escribe tu consulta:'
          ],
          quicks
        );
      }
    }

    // Registrar interacción en base de datos
    try {
      const interactionRepository = AppDataSource.getRepository(ChatbotInteraction);
      const interaction = interactionRepository.create({
        parentPhone: phone,
        messageReceived: message || (documentUrl ? 'Archivo adjunto' : 'Consulta'),
        messageSent: response.reply,
        resolvedIntent,
      });
      await interactionRepository.save(interaction);
    } catch (_) {}

    return response;
  }

  // Método auxiliar para finalizar y guardar la justificación en la BD
  private async finalizeJustificationRegistration(
    phone: string,
    student: any,
    draft: JustificationDraftSession,
    fileName?: string,
    hasMultipleStudents: boolean = false
  ): Promise<ChatbotResponse> {
    const selectedDate = draft.selectedDate || new Date().toISOString().split('T')[0];
    const reason = draft.reason || 'Justificación reportada por el apoderado vía Chatbot';
    const docUrl = draft.documentUrl || null;
    const docName = draft.fileName || fileName;

    const justificationRepo = AppDataSource.getRepository('JUSTIFICACIONES');
    const existing: any = await justificationRepo.findOne({
      where: { student: { id: student.id }, absenceDate: selectedDate }
    });
    const isUpdate = !!existing;

    // Guardar o Actualizar la Justificación en estado 'pendiente' (EN ESPERA DE APROBACIÓN POR DOCENTE/ADMIN)
    await justificationService.createJustification(
      student.id,
      selectedDate,
      reason,
      'chatbot',
      docUrl || undefined,
      'pendiente'
    );

    // Limpiar borrador de la sesión activa
    delete activeSessions[phone]?.draft;

    const bubbles: string[] = [];

    if (docUrl) {
      bubbles.push(`📎 *Evidencia recibida*: Documento adjunto ${docName ? `("${docName}") ` : ''}vinculado exitosamente a la solicitud.`);
    }

    const title = isUpdate
      ? '✓ *Solicitud de Justificación Actualizada Exitosamente*'
      : '✓ *Solicitud de Justificación Registrada Exitosamente*';

    bubbles.push(
      `${title}\n\n` +
      `• *Estudiante*: ${student.firstName} ${student.lastName}\n` +
      `• *Fecha Justificada*: ${selectedDate}\n` +
      `• *Motivo*: ${reason}\n\n` +
      `⏳ **Estado actual**: *EN ESPERA DE REVISIÓN Y APROBACIÓN POR EL DOCENTE*.`
    );

    bubbles.push('El docente revisará la información y te notificaremos cuando la justificación sea admitida.');

    const quicks = ['📌 Estado de Solicitudes', '📋 Ver Asistencias', '🏠 Menú Principal'];
    if (hasMultipleStudents) quicks.push('🔄 Cambiar de Hijo');
    const finalResponse = buildResponse(bubbles, quicks);

    try {
      const interactionRepository = AppDataSource.getRepository(ChatbotInteraction);
      const interaction = interactionRepository.create({
        parentPhone: phone,
        messageReceived: 'Confirmación de justificación',
        messageSent: finalResponse.reply,
        resolvedIntent: 'justification_finalized',
      });
      await interactionRepository.save(interaction);
    } catch (_) {}

    return finalResponse;
  }

  // Limpiador inteligente de motivos: extrae el motivo real y detecta intención de adjuntar documento
  private cleanReasonText(input: string): { cleanReason: string; hasAttachmentIntent: boolean } {
    if (!input) return { cleanReason: '', hasAttachmentIntent: false };
    const raw = input.trim();

    // 1. Detección de intención de adjuntar documento o evidencia
    const hasAttachmentIntent = /(?:quiero|voy a|te voy a|deseo|puedo|para|tengo|adjunto|anexo|te paso|voy a pasar)\s+(?:un|el|la|mi)?\s*(?:pdf|archivo|documento|foto|imagen|constancia|descanso|receta|comprobante|certificado|evidencia)?\s*(?:m[eé]dico|de descanso|adjunto)?/i.test(raw) ||
      /(?:adjuntar|anexar|subir|mandar|enviar)\s+(?:un|el|la|mi)?\s*(?:pdf|archivo|documento|foto|imagen|constancia|descanso|receta|certificado)/i.test(raw);

    // 2. Limpieza de frases de adjuntar y ruido
    let cleaned = raw
      .replace(/(?:,|y|\.)?\s*(?:quiero|voy a|te voy a|deseo|puedo|para)\s+(?:adjuntar|enviar|subir|pasar|anexar|mandar)\s+.*$/i, '')
      .replace(/(?:,|y|\.)?\s*(?:tengo|adjunto|anexo|te adjunto|te paso)\s+(?:el|un|la|mi)\s+(?:pdf|archivo|documento|foto|imagen|descanso|receta|certificado).*$/i, '')
      .replace(/(?:,|y|\.)?\s*(?:para\s+)?adjuntar\s+(?:un|el|la|mi)?\s*(?:pdf|archivo|documento|foto|imagen|descanso|receta|certificado).*$/i, '')
      .replace(/^(?:quiero|voy a|deseo)\s+(?:adjuntar|enviar|subir)\s+(?:un|el|la|mi)?\s*(?:pdf|archivo|documento|foto|imagen|constancia|descanso|receta)?\s*(?:de\s+)?/i, '')
      .trim();

    // Limpiar signos finales
    cleaned = cleaned.replace(/[,.\-_]+$/, '').trim();

    // 3. Si quedó muy corto o vacío por la remoción, extraer motivo de salud reconocible
    if (cleaned.length < 3) {
      if (/cita\s*m[eé]dica/i.test(raw)) cleaned = 'Cita médica';
      else if (/descanso\s*m[eé]dico/i.test(raw)) cleaned = 'Descanso médico';
      else if (/receta/i.test(raw)) cleaned = 'Atención médica / Receta';
      else if (/fiebre|dolor|malestar|gripe|infecci[oó]n|est[oó]mago/i.test(raw)) cleaned = 'Problemas de salud';
      else if (/emergencia/i.test(raw)) cleaned = 'Emergencia familiar';
      else cleaned = raw.trim();
    }

    // Capitalizar primera letra y normalizar tildes comunes
    if (cleaned.length > 0) {
      cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
    if (/^cita\s*medica$/i.test(cleaned)) cleaned = 'Cita médica';
    if (/^descanso\s*medico$/i.test(cleaned)) cleaned = 'Descanso médico';

    return { cleanReason: cleaned, hasAttachmentIntent };
  }

  // Formateador amigable de fechas con nombre del día en español
  private formatDateFriendly(dateStr: string): string {
    if (!dateStr) return '';
    try {
      const [y, m, d] = dateStr.split('-').map(Number);
      const dateObj = new Date(y, m - 1, d);
      const days = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
      const months = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
      const dayName = days[dateObj.getDay()] || '';
      const monthName = months[dateObj.getMonth()] || '';
      return `${dayName} ${d} de ${monthName} (${dateStr})`;
    } catch (_) {
      return dateStr;
    }
  }

  // Extractor inteligente de motivos dentro de una frase conversacional
  private extractReasonFromText(text: string): string | undefined {
    if (!text) return undefined;
    const clean = text.trim();

    // 1. Patrones con conectores explicativos ("porque...", "por motivo de...", "debido a...", "ya que...")
    const matchExplicit = clean.match(/(?:porque|por motivo de|por causa de|debido a|ya que|por raz[oó]n de|motivo:?)\s+([^.]+)/i);
    if (matchExplicit && matchExplicit[1].trim().length >= 4) {
      let r = matchExplicit[1].trim();
      r = r.replace(/(?:el\s+)?(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|ayer|hoy)/gi, '').trim();
      const cleaned = this.cleanReasonText(r).cleanReason;
      if (cleaned.length >= 4) return cleaned;
    }

    // 2. Patrones directos con "por [motivo médico/salud]"
    const matchPor = clean.match(/\bpor\s+([a-záéíóúñ\s]{4,40})/i);
    if (matchPor && matchPor[1].trim().length >= 4) {
      const candidate = matchPor[1].trim();
      if (!['favor', 'aqui', 'aquí', 'whatsapp', 'este medio'].includes(candidate.toLowerCase())) {
        const cleaned = this.cleanReasonText(candidate).cleanReason;
        if (cleaned.length >= 4) return cleaned;
      }
    }

    // 3. Frases comunes de salud ("tenía fiebre", "estuvo enfermo", "fue al médico", "cita médica")
    const healthPhrases = [
      'cita médica', 'cita medica', 'descanso médico', 'descanso medico', 'estuvo enfermo',
      'estuvo enferma', 'tenía fiebre', 'tenia fiebre', 'dolor de estómago', 'dolor de estomago',
      'infección', 'infeccion', 'operación', 'operacion', 'accidente', 'emergencia familiar',
      'problema de salud', 'gripe', 'malestar general'
    ];
    for (const phrase of healthPhrases) {
      if (clean.toLowerCase().includes(phrase)) {
        return this.cleanReasonText(phrase).cleanReason;
      }
    }

    // 4. Si la frase contiene mención directa de cita o descanso
    if (/cita\s*m[eé]dica/i.test(clean)) return 'Cita médica';
    if (/descanso\s*m[eé]dico/i.test(clean)) return 'Descanso médico';

    return undefined;
  }

  // Método conversacional para parsear selección de fechas por día de la semana, relativos o números
  private parseDateSelection(input: string, candidateDates: string[]): string | undefined {
    const clean = input.trim().toLowerCase();

    // 1. Número de opción ("1", "2", "la 1", "opción 2")
    const optionMatch = clean.match(/(?:opci[oó]n\s+|la\s+|#\s*)?(\d+)/i);
    if (optionMatch) {
      const num = parseInt(optionMatch[1], 10);
      if (!isNaN(num) && num >= 1 && num <= candidateDates.length) {
        return candidateDates[num - 1];
      }
    }

    // 2. Coincidencia directa de formato YYYY-MM-DD
    for (const d of candidateDates) {
      if (clean.includes(d)) return d;
    }

    const now = new Date();
    const formatDate = (date: Date): string => {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    };

    // 3. Términos relativos: "hoy", "ayer", "anteayer", "antier"
    if (clean.includes('hoy')) {
      const todayStr = formatDate(now);
      const match = candidateDates.find(d => d === todayStr);
      return match || todayStr;
    }

    if (clean.includes('ayer') && !clean.includes('anteayer') && !clean.includes('antier')) {
      const yDate = new Date(now);
      yDate.setDate(yDate.getDate() - 1);
      const yStr = formatDate(yDate);
      const match = candidateDates.find(d => d === yStr);
      return match || yStr;
    }

    if (clean.includes('anteayer') || clean.includes('antier')) {
      const bDate = new Date(now);
      bDate.setDate(bDate.getDate() - 2);
      const bStr = formatDate(bDate);
      const match = candidateDates.find(d => d === bStr);
      return match || bStr;
    }

    // 4. Reconocimiento de días de la semana (lunes, martes, miércoles, etc.)
    const WEEKDAY_NAMES: { [name: string]: number } = {
      'domingo': 0,
      'lunes': 1,
      'martes': 2,
      'miercoles': 3,
      'miércoles': 3,
      'jueves': 4,
      'viernes': 5,
      'sabado': 6,
      'sábado': 6
    };

    for (const [dayName, dayNum] of Object.entries(WEEKDAY_NAMES)) {
      if (clean.includes(dayName)) {
        // A) Buscar en candidateDates cuál corresponde a ese día de la semana
        for (const cand of candidateDates) {
          const [cy, cm, cd] = cand.split('-').map(Number);
          const candDate = new Date(cy, cm - 1, cd);
          if (candDate.getDay() === dayNum) {
            return cand;
          }
        }
        // B) Si no está en las fechas candidatas, calcular el día de la semana más reciente
        const targetDate = new Date(now);
        let diff = now.getDay() - dayNum;
        if (diff <= 0) {
          diff += 7; // El día de la semana pasada
        }
        targetDate.setDate(now.getDate() - diff);
        return formatDate(targetDate);
      }
    }

    // 5. Día del mes ("el 16", "16 de octubre", "15")
    const dayMatch = clean.match(/(?:el\s+)?(\d{1,2})(?:\s+de\s+[a-záéíóú]+)?/i);
    if (dayMatch) {
      const dayNum = parseInt(dayMatch[1], 10);
      for (const d of candidateDates) {
        const parts = d.split('-');
        if (parts.length === 3 && parseInt(parts[2], 10) === dayNum) {
          return d;
        }
      }
    }

    return undefined;
  }

  async getInteractionsHistory(): Promise<ChatbotInteraction[]> {
    const interactionRepository = AppDataSource.getRepository(ChatbotInteraction);
    return interactionRepository.find({ order: { timestamp: 'DESC' } });
  }
}
export const chatbotService = new ChatbotService();
