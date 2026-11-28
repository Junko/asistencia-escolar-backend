import axios from 'axios';
import { env } from '../config/env';

export interface GeminiContext {
  studentFirstName: string;
  courseName: string;
  recentAttendances: { date: string; status: string; checkInTime?: string; reason?: string }[];
  recentJustifications: { date: string; status: string; reason: string }[];
  candidateAbsenceDates: string[];
  siblings?: string[];
  currentStep?: string;
  draftDate?: string;
  draftReason?: string;
}

export interface GeminiResponse {
  bubbles: string[];
  quickReplies: string[];
  intent: 'justificar' | 'consultar_asistencia' | 'estado_solicitudes' | 'cambiar_hijo' | 'pregunta_general' | 'saludo' | 'desacuerdo' | 'otro';
  extractedDate?: string | null;
  extractedReason?: string | null;
}

export class GeminiService {
  private readonly baseUrl = 'https://generativelanguage.googleapis.com/v1beta/models';
  private readonly modelCandidates = [
    'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-3.1-flash-lite',
    'gemini-3.8-flash'
  ];

  isAvailable(): boolean {
    return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 10);
  }

  /**
   * Genera una respuesta inteligente con Gemini 1.5 Flash aplicando estrictas restricciones
   * de privacidad sobre los datos del alumno y de la institución.
   */
  async generateChatResponse(userMessage: string, context: GeminiContext): Promise<GeminiResponse | null> {
    if (!this.isAvailable()) {
      return null;
    }

    try {
      // 1. Sanitizar datos: NINGÚN DNI, teléfono, contraseña o dato confidencial se envía a la API
      const sanitizedAttendance = context.recentAttendances.slice(0, 5).map(a => 
        `- ${a.date}: ${a.status.toUpperCase()}${a.checkInTime ? ` (Ingreso: ${a.checkInTime})` : ''}`
      ).join('\n') || 'Sin registros recientes';

      const sanitizedJustifications = context.recentJustifications.slice(0, 5).map(j => 
        `- ${j.date}: ${j.status.toUpperCase()} (Motivo: "${j.reason}")`
      ).join('\n') || 'Sin solicitudes registradas';

      const candidateDatesStr = context.candidateAbsenceDates.join(', ') || 'Ninguna (Asistencia regular completa)';
      const siblingsStr = context.siblings && context.siblings.length > 0 
        ? context.siblings.join(', ') 
        : 'Hijo único matriculado';

      // 2. Construir el System Prompt con restricciones de seguridad y contexto
      const systemInstruction = `
Eres "EduAsistente", un asistente virtual empático, cálido, educado y conciso de la institución educativa para padres de familia y apoderados.

=== REGLAS ESTRICTAS DE PRIVACIDAD Y SEGURIDAD (OBLIGATORIAS) ===
1. PRIVACIDAD TOTAL: Solo tienes permitido hablar sobre el estudiante asignado en este contexto (${context.studentFirstName}).
2. NUNCA inventes notas académicas, calificaciones, promedios, dirección, teléfono ni información personal de otros alumnos o profesores.
3. VERACIDAD TOTAL EN ASISTENCIAS: No asumas ni inventes que un alumno tiene 100% de asistencia o asistencia perfecta a menos que en el contexto figuren registros de asistencia con estatus PRESENTE. Si no hay registros de asistencia en el contexto o hay varios hijos sin seleccionar, NO inventes estados de asistencia; pídele amablemente al apoderado que indique sobre cuál de sus hijos desea consultar.
4. Si el apoderado pregunta por datos de otros estudiantes o notas no provistas en el contexto, responde amablemente que por la ley de protección de datos personales escolares no tienes acceso a esa información.
5. Mantén tus respuestas claras y adaptadas para lectura rápida en pantallas de celulares (máximo 1 o 2 párrafos concisos por burbuja).
6. Usa un tono cálido y empático con emojis apropiados (📚, 🏫, ✅, 📋, 🙏).

=== REGLAS INSTITUCIONALES DEL COLEGIO ===
- Horario de ingreso: 7:45 AM a 8:00 AM.
- Tolerancia máxima: hasta las 8:15 AM (luego de esa hora se marca como TARDANZA).
- Justificaciones: Las inasistencias o tardanzas se pueden justificar dentro de las 48 a 72 horas hábiles.
- Sustentos válidos: Receta médica, constancia de atención, certificado médico en PDF o foto, o motivos de fuerza mayor. Las justificaciones son revisadas por los docentes o coordinadores académicos.
- Si el alumno tiene "Asistencia Regular" (100% presente), felicita al padre y dile que no tiene faltas pendientes por justificar.

=== CONTEXTO DEL ESTUDIANTE ACTUAL ===
- Nombre del alumno: ${context.studentFirstName}
- Grado / Sección: ${context.courseName}
- Hermanos a cargo del apoderado: ${siblingsStr}
- Fechas de inasistencias/tardanzas pendientes de justificar: ${candidateDatesStr}
- Historial reciente de asistencias:
${sanitizedAttendance}
- Historial reciente de solicitudes de justificación:
${sanitizedJustifications}
${context.currentStep ? `- Paso actual de justificación en curso: ${context.currentStep}` : ''}
${context.draftDate ? `- Fecha seleccionada en borrador: ${context.draftDate}` : ''}
${context.draftReason ? `- Motivo registrado en borrador: ${context.draftReason}` : ''}

=== FORMATO DE SALIDA OBLIGATORIO (JSON) ===
Debes responder ÚNICAMENTE con un JSON válido con la siguiente estructura exacta:
{
  "bubbles": ["Texto de la burbuja 1", "Texto opcional de la burbuja 2"],
  "quickReplies": ["Opcion 1", "Opcion 2", "Opcion 3"],
  "intent": "justificar" | "consultar_asistencia" | "estado_solicitudes" | "cambiar_hijo" | "pregunta_general" | "saludo" | "desacuerdo" | "otro",
  "extractedDate": "YYYY-MM-DD" o null (si el padre mencionó alguna fecha específica de inasistencia),
  "extractedReason": "texto del motivo" o null (si el padre mencionó el motivo médico o personal)
}
`;

      const requestBody = {
        contents: [
          {
            role: 'user',
            parts: [
              { text: systemInstruction },
              { text: `Mensaje del apoderado: "${userMessage}"` }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 600,
          responseMimeType: 'application/json'
        }
      };

      let textContent: string | null = null;

      for (const model of this.modelCandidates) {
        try {
          const response = await axios.post(
            `${this.baseUrl}/${model}:generateContent?key=${env.GEMINI_API_KEY}`,
            requestBody,
            {
              headers: { 'Content-Type': 'application/json' },
              timeout: 6000
            }
          );
          const candidate = response.data?.candidates?.[0];
          textContent = candidate?.content?.parts?.[0]?.text;
          if (textContent) {
            break;
          }
        } catch (mErr: any) {
          // Si el modelo específico da 503 o 404, intentar el siguiente candidato
          continue;
        }
      }

      if (!textContent) {
        return null;
      }

      // Parsear respuesta JSON garantizada
      const parsed: GeminiResponse = JSON.parse(textContent);

      // Validar que contenga campos mínimos
      if (!parsed.bubbles || !Array.isArray(parsed.bubbles) || parsed.bubbles.length === 0) {
        return null;
      }

      // Asegurar que quickReplies sea un arreglo
      if (!Array.isArray(parsed.quickReplies) || parsed.quickReplies.length === 0) {
        parsed.quickReplies = ['📋 Ver Asistencias', '📝 Justificar Inasistencia', '📌 Estado de Solicitudes'];
        if (context.siblings && context.siblings.length > 0) {
          parsed.quickReplies.push('🔄 Cambiar de Hijo');
        }
      }

      return parsed;
    } catch (error: any) {
      console.warn('[GeminiService] No se pudo obtener respuesta de Gemini API, usando motor local:', error.message);
      return null;
    }
  }
}

export const geminiService = new GeminiService();
