import { ActivityDay, conconiDayToPrescription, durationLabel, formatAerobicDay } from "./aerobic-activity-format";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Alert } from "react-native";
import { getTrainerBranding, TrainerBranding } from "@/services/trainer-branding-store";

export type ConconiStageEntry = {
  stage: number;
  speedKmh: number;
  heartRateBpm: number;
  rpe?: number;
};

export type DayProtocolPrescription = {
  id: string;
  dayOfWeek: "Segunda" | "Terça" | "Quarta" | "Quinta" | "Sexta" | "Sábado" | "Domingo";
  activeDurationMinutes?: number;
  activeSpeedKmh?: number;
  intervalsCount?: number;
  pauseDurationMinutes?: number;
  pauseSpeedKmh?: number;
  continuousMinutes?: number;
  continuousSpeedKmh?: number;
  totalVolumeMinutes: number;
  description: string;
  /** descanso entre tiros e contínuo; padrão 2 min */
  restBetweenBlocksMinutes?: number;
  /** ex.: "2 a 3 minutos a 3.5 - 4km/h"; vazio desliga */
  cooldownText?: string;
};

export type AerobicConconiProtocol = {
  id: string;
  trainerId: string;
  studentId: string;
  studentName: string;
  studentAvatar?: string;
  protocolDate: string;
  title: string;
  warmupText: string;
  conconiTestResult?: {
    environment: "esteira" | "bike" | "pista";
    stages: ConconiStageEntry[];
    deflectionHeartRate?: number;
    deflectionSpeedKmh?: number;
    maxHeartRate?: number;
    vo2MaxEstimate?: number;
    zones: {
      z1Recovery: string;
      z2Aerobic: string;
      z3Threshold: string;
      z4Vo2Max: string;
      z5Anaerobic: string;
    };
  };
  daysPrescription: DayProtocolPrescription[];
  generalNotes?: string;
  createdAt: string;
  updatedAt: string;
};

const STORAGE_KEY_PREFIX = "@dragoncorp/conconi_protocols_v1:";

export const DEFAULT_SAMPLE_CONCONI_PROTOCOL: AerobicConconiProtocol = {
  id: "conconi-proto-sample",
  trainerId: "trainer",
  studentId: "student-1",
  studentName: "Charles Nóbrega",
  protocolDate: new Date().toISOString().slice(0, 10),
  title: "PROTOCOLO AERÓBIO",
  warmupText: "5 minutos de aquecimento na esteira - 4 a 6km/h (progressivo)",
  conconiTestResult: {
    environment: "esteira",
    stages: [
      { stage: 1, speedKmh: 4.0, heartRateBpm: 108 },
      { stage: 2, speedKmh: 4.5, heartRateBpm: 118 },
      { stage: 3, speedKmh: 5.0, heartRateBpm: 128 },
      { stage: 4, speedKmh: 5.5, heartRateBpm: 138 },
      { stage: 5, speedKmh: 6.0, heartRateBpm: 148 },
      { stage: 6, speedKmh: 6.5, heartRateBpm: 156 },
      { stage: 7, speedKmh: 7.0, heartRateBpm: 162 },
      { stage: 8, speedKmh: 7.5, heartRateBpm: 167 },
      { stage: 9, speedKmh: 8.0, heartRateBpm: 170 },
    ],
    deflectionHeartRate: 156,
    deflectionSpeedKmh: 6.5,
    maxHeartRate: 172,
    vo2MaxEstimate: 42.5,
    zones: {
      z1Recovery: "105 a 125 bpm (< 5.0 km/h)",
      z2Aerobic: "126 a 145 bpm (5.0 a 6.0 km/h)",
      z3Threshold: "146 a 156 bpm (6.0 a 6.5 km/h)",
      z4Vo2Max: "157 a 166 bpm (6.6 a 7.5 km/h)",
      z5Anaerobic: "> 167 bpm (> 7.5 km/h)",
    },
  },
  daysPrescription: [
    {
      id: "dp-1",
      dayOfWeek: "Segunda",
      intervalsCount: 3,
      activeDurationMinutes: 2,
      activeSpeedKmh: 10.5,
      pauseDurationMinutes: 1,
      pauseSpeedKmh: 5,
      continuousMinutes: 9,
      continuousSpeedKmh: 9.5,
      totalVolumeMinutes: 23,
      description: "Intervalado e contínuo.",
    },
    {
      id: "dp-2",
      dayOfWeek: "Quarta",
      intervalsCount: 7,
      activeDurationMinutes: 1,
      activeSpeedKmh: 11.5,
      pauseDurationMinutes: 2,
      pauseSpeedKmh: 5.5,
      totalVolumeMinutes: 21,
      description: "Tiros de 1 minuto.",
    },
    {
      id: "dp-3",
      dayOfWeek: "Sexta",
      intervalsCount: 5,
      activeDurationMinutes: 0.5,
      activeSpeedKmh: 12,
      pauseDurationMinutes: 0.5,
      pauseSpeedKmh: 6,
      continuousMinutes: 10,
      continuousSpeedKmh: 9.5,
      totalVolumeMinutes: 20,
      description: "Tiros curtos e contínuo.",
    },
  ],
  generalNotes: "O protocolo será atualizado a cada 2 semanas se forem feitos 2 vezes cada treino.",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export async function listConconiProtocols(
  trainerId = "trainer",
  studentId?: string
): Promise<AerobicConconiProtocol[]> {
  try {
    const raw = await AsyncStorage.getItem(`${STORAGE_KEY_PREFIX}${trainerId}`);
    if (!raw) {
      if (trainerId === "trainer" || trainerId === "demo-trainer") {
        return studentId ? [DEFAULT_SAMPLE_CONCONI_PROTOCOL].filter((p) => p.studentId === studentId) : [DEFAULT_SAMPLE_CONCONI_PROTOCOL];
      }
      return [];
    }
    const list: AerobicConconiProtocol[] = JSON.parse(raw);
    if (studentId) {
      return list.filter((p) => p.studentId === studentId);
    }
    return list;
  } catch {
    return [];
  }
}

export async function getActiveConconiProtocolForStudent(
  studentId: string,
  trainerId = "trainer"
): Promise<AerobicConconiProtocol | null> {
  try {
    const protocols = await listConconiProtocols(trainerId, studentId);
    if (protocols.length === 0) {
      // If student is student-1 or demo, return sample
      if (studentId === "student-1" || studentId === "demo-student" || studentId === "user-student-1") {
        return DEFAULT_SAMPLE_CONCONI_PROTOCOL;
      }
      return null;
    }
    // Return the most recently updated protocol
    return protocols[0];
  } catch {
    return null;
  }
}

export async function saveConconiProtocol(protocol: AerobicConconiProtocol): Promise<void> {
  const list = await listConconiProtocols(protocol.trainerId);
  const filtered = list.filter((p) => p.id !== protocol.id);
  const updatedList = [protocol, ...filtered];
  await AsyncStorage.setItem(
    `${STORAGE_KEY_PREFIX}${protocol.trainerId}`,
    JSON.stringify(updatedList)
  );
}

export async function deleteConconiProtocol(
  id: string,
  trainerId = "trainer"
): Promise<void> {
  const list = await listConconiProtocols(trainerId);
  const updatedList = list.filter((p) => p.id !== id);
  await AsyncStorage.setItem(
    `${STORAGE_KEY_PREFIX}${trainerId}`,
    JSON.stringify(updatedList)
  );
}

function getInitials(name: string): string {
  const clean = (name || "").trim();
  if (!clean) return "A";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatBrDate(dateStr?: string): string {
  if (!dateStr) return "-";
  const clean = dateStr.trim();
  if (clean.length === 10 && clean.includes("-")) {
    const [y, m, d] = clean.split("-");
    return `${d}/${m}/${y}`;
  }
  const date = new Date(dateStr);
  if (!Number.isNaN(date.getTime())) {
    return date.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }
  return dateStr;
}


function escapeActivity(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function renderActivityHtml(days: ActivityDay[]): string {
  const seg = (k: string, t: string) => {
    const e = escapeActivity(t);
    if (k === "day") return `<span style="color:#F5A524;font-weight:700;text-decoration:underline;background:#2A1D06">${e}</span>`;
    if (k === "block") return `<span style="color:#5FE3D3;background:#0E2E2B;padding:0 3px">${e}</span>`;
    if (k === "rest") return `&lt;<span style="color:#C084FC">${escapeActivity(t.replace(/^<|>$/g, ""))}</span>&gt;`;
    if (k === "calm") return `<span style="color:#C084FC;background:#2A1438;padding:0 3px">${e}</span>`;
    if (k === "speed") return `<span style="text-decoration:underline">${e}</span>`;
    return e;
  };
  const body = days
    .map(
      (d) =>
        d.lines.map((l) => `<div>${l.map((x) => seg(x.kind, x.text)).join("")}</div>`).join("") +
        `<div style="margin-top:12px">${seg("block", "Duração")}: ${durationLabel(d)}</div>`
    )
    .join('<div style="height:20px"></div>');
  return `<div style="background:#050506;color:#F2F2F4;border-radius:14px;padding:20px 22px;font-size:14px;line-height:1.75;page-break-inside:avoid">${body}</div>`;
}

export async function generateConconiProtocolPdfHtml(
  protocol: AerobicConconiProtocol,
  trainerId = "trainer"
): Promise<string> {
  const branding: TrainerBranding = await getTrainerBranding(trainerId);

  const primaryColor = branding.primaryColor || "#D90000";
  const trainerName = branding.displayName || "Personal DragonCorp";
  const businessName = branding.businessName || "DragonCorp";
  const professionalId = branding.professionalId || "CREF 000000-G/SP";
  const trainerEmail = branding.email || "";
  const trainerPhone = branding.phone || "";
  const trainerAvatar = branding.avatarUrl || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500";
  const trainerTagline = branding.tagline || "Treinamento Cardiorrespiratório & Performance";

  const studentInitials = getInitials(protocol.studentName);
  const studentAvatarUrl = protocol.studentAvatar || "";
  const formattedProtocolDate = formatBrDate(protocol.protocolDate);
  const formattedEmissionDate = new Date().toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  // mesmo texto e cores da "Minha atividade" do app
  const daysHtml = renderActivityHtml(
    protocol.daysPrescription.map((d) => formatAerobicDay(conconiDayToPrescription(d, protocol.warmupText)))
  );

  const testResultHtml = protocol.conconiTestResult
    ? `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 24px; page-break-inside: avoid;">
        <div style="font-size: 12px; font-weight: 900; color: #0f172a; margin-bottom: 10px; text-transform: uppercase; letter-spacing: 0.5px;">
          📊 Parâmetros Fisiológicos Obtidos (Teste de Conconi em ${protocol.conconiTestResult.environment.toUpperCase()}):
        </div>
        <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 12px;">
          <div style="background: #ffffff; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0; text-align: center;">
            <div style="color: #64748b; font-size: 10.5px; font-weight: 700;">FC no Limiar (LAN)</div>
            <strong style="color: ${primaryColor}; font-size: 15px; font-weight: 900;">${protocol.conconiTestResult.deflectionHeartRate || 158} bpm</strong>
          </div>
          <div style="background: #ffffff; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0; text-align: center;">
            <div style="color: #64748b; font-size: 10.5px; font-weight: 700;">Velocidade no Limiar</div>
            <strong style="color: ${primaryColor}; font-size: 15px; font-weight: 900;">${protocol.conconiTestResult.deflectionSpeedKmh || 11.5} km/h</strong>
          </div>
          <div style="background: #ffffff; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0; text-align: center;">
            <div style="color: #64748b; font-size: 10.5px; font-weight: 700;">FC Máxima</div>
            <strong style="color: #0f172a; font-size: 15px; font-weight: 900;">${protocol.conconiTestResult.maxHeartRate || 172} bpm</strong>
          </div>
          <div style="background: #ffffff; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0; text-align: center;">
            <div style="color: #64748b; font-size: 10.5px; font-weight: 700;">VO2 Máx Estimado</div>
            <strong style="color: #0f172a; font-size: 15px; font-weight: 900;">${protocol.conconiTestResult.vo2MaxEstimate || 42.5} ml/kg/min</strong>
          </div>
        </div>

        <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px;">
          <div style="font-size: 11.5px; font-weight: 900; color: #0f172a; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px;">Zonas de Treinamento Prescritas:</div>
          <div style="display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; font-size: 10.5px;">
            <div style="border-left: 3px solid #10B981; padding-left: 6px;"><strong>Z1:</strong><br/><span style="color: #475569; font-weight: 700;">${protocol.conconiTestResult.zones.z1Recovery}</span></div>
            <div style="border-left: 3px solid #3B82F6; padding-left: 6px;"><strong>Z2:</strong><br/><span style="color: #475569; font-weight: 700;">${protocol.conconiTestResult.zones.z2Aerobic}</span></div>
            <div style="border-left: 3px solid #F59E0B; padding-left: 6px;"><strong>Z3:</strong><br/><span style="color: #475569; font-weight: 700;">${protocol.conconiTestResult.zones.z3Threshold}</span></div>
            <div style="border-left: 3px solid #EA580C; padding-left: 6px;"><strong>Z4:</strong><br/><span style="color: #475569; font-weight: 700;">${protocol.conconiTestResult.zones.z4Vo2Max}</span></div>
            <div style="border-left: 3px solid #EF4444; padding-left: 6px;"><strong>Z5:</strong><br/><span style="color: #475569; font-weight: 700;">${protocol.conconiTestResult.zones.z5Anaerobic}</span></div>
          </div>
        </div>
      </div>
    `
    : "";

  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${protocol.title} - ${protocol.studentName}</title>
        <style>
          @page {
            margin: 14mm 12mm 14mm 12mm;
            size: A4 portrait;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            color: #0f172a;
            background: #ffffff;
            margin: 0;
            padding: 0;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          * {
            box-sizing: border-box;
          }
          .pdf-wrapper {
            width: 100%;
            padding: 2px 4px;
          }
        </style>
      </head>
      <body>
        <div class="pdf-wrapper">
          <!-- HEADER DO PERSONAL & MARCA -->
          <header style="border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px; display: flex; align-items: center; justify-content: space-between;">
            <div style="display: flex; align-items: center; gap: 14px;">
              <img src="${trainerAvatar}" alt="Foto Personal" style="width: 56px; height: 56px; border-radius: 50%; object-fit: cover; border: 2px solid ${primaryColor}; box-shadow: 0 2px 4px rgba(0,0,0,0.1);" />
              <div>
                <div style="font-size: 11px; font-weight: 900; color: ${primaryColor}; text-transform: uppercase; letter-spacing: 0.6px;">${businessName}</div>
                <h1 style="margin: 2px 0 0 0; font-size: 20px; font-weight: 900; color: #0f172a; letter-spacing: -0.4px;">${trainerName}</h1>
                <div style="font-size: 11px; color: #64748b; font-weight: 600; margin-top: 2px;">${professionalId} • ${trainerTagline}</div>
              </div>
            </div>
            <div style="text-align: right; font-size: 11.5px; color: #475569; line-height: 1.5;">
              ${trainerPhone ? `<div><strong>WhatsApp:</strong> ${trainerPhone}</div>` : ""}
              ${trainerEmail ? `<div><strong>E-mail:</strong> ${trainerEmail}</div>` : ""}
              <div style="color: #94a3b8; font-size: 10px; margin-top: 4px; font-weight: 600;">Prescrição emitida em ${formattedEmissionDate}</div>
            </div>
          </header>

          <!-- BANNER DE IDENTIFICAÇÃO DO ALUNO & PROTOCOLO -->
          <section style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px 18px; margin-bottom: 22px; page-break-inside: avoid;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
              <div style="display: flex; align-items: center; gap: 14px;">
                ${
                  studentAvatarUrl
                    ? `<img src="${studentAvatarUrl}" alt="${protocol.studentName}" style="width: 52px; height: 52px; border-radius: 50%; object-fit: cover; border: 2px solid ${primaryColor}; box-shadow: 0 2px 4px rgba(0,0,0,0.1);" />`
                    : `<div style="width: 52px; height: 52px; border-radius: 50%; background: linear-gradient(135deg, ${primaryColor}, #800000); color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 19px; font-weight: 900; border: 2px solid ${primaryColor}; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">${studentInitials}</div>`
                }
                <div>
                  <span style="font-size: 10px; font-weight: 900; color: #64748b; text-transform: uppercase; letter-spacing: 0.6px;">ALUNO PRESCRITO</span>
                  <h2 style="margin: 2px 0 0 0; font-size: 19px; font-weight: 900; color: #0f172a; letter-spacing: -0.3px;">${protocol.studentName}</h2>
                </div>
              </div>
              <div style="text-align: right;">
                <span style="background: ${primaryColor}; color: #ffffff; font-size: 12px; font-weight: 900; padding: 5px 12px; border-radius: 20px; display: inline-block; box-shadow: 0 1px 3px rgba(0,0,0,0.15);">
                  ${protocol.title}
                </span>
              </div>
            </div>

            <div style="display: flex; gap: 16px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 12px;">
              <div><span style="color: #64748b; font-weight: 700;">Data da Prescrição:</span> <strong style="color: #0f172a;">${formattedProtocolDate}</strong></div>
              <div><span style="color: #64748b; font-weight: 700;">Sessões Semanais:</span> <strong style="color: #0f172a;">${protocol.daysPrescription.length} dias programados</strong></div>
            </div>
          </section>

          <!-- LAUDO DO TESTE DE CONCONI -->
          ${testResultHtml}

          <!-- AQUECIMENTO EM DESTAQUE -->
          <section style="background: #fef2f2; border: 1px solid #fee2e2; border-left: 4px solid ${primaryColor}; border-radius: 10px; padding: 14px 16px; margin-bottom: 22px; page-break-inside: avoid;">
            <div style="font-size: 11px; font-weight: 900; color: #991b1b; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 4px;">
              Aquecimento Obrigatório
            </div>
            <div style="font-size: 13.5px; font-weight: 800; color: #b91c1c; line-height: 1.5;">
              ${protocol.warmupText}
            </div>
          </section>

          <!-- PRESCRIÇÃO SEMANAL DETALHADA -->
          <section style="margin-bottom: 24px;">
            <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 14px; padding-bottom: 6px; border-bottom: 2px solid ${primaryColor};">
              <div style="width: 6px; height: 18px; background: ${primaryColor}; border-radius: 3px;"></div>
              <h3 style="margin: 0; font-size: 16px; font-weight: 900; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px;">
                Divisão do Treino Aeróbico por Dia da Semana
              </h3>
            </div>
            ${daysHtml}
          </section>

          <!-- INSTRUÇÕES GERAIS -->
          ${
            protocol.generalNotes
              ? `
              <section style="background: #f8fafc; border: 1px solid #e2e8f0; border-left: 3px solid ${primaryColor}; padding: 12px 16px; margin-top: 16px; border-radius: 0 8px 8px 0; font-size: 12px; color: #334155; line-height: 1.5; page-break-inside: avoid;">
                <strong style="color: #0f172a;">Orientações Gerais do Treinador:</strong> ${protocol.generalNotes}
              </section>
            `
              : ""
          }

          <!-- FOOTER COM MARCA E SEGURANÇA -->
          <footer style="margin-top: 36px; padding-top: 14px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; color: #94a3b8; page-break-inside: avoid;">
            <div>
              <strong style="color: #64748b;">${businessName}</strong> • Prescrição oficial de Treinamento Cardiorrespiratório & Teste de Conconi.
            </div>
            <div style="font-weight: 700;">
              DragonCorp Cardio Engine
            </div>
          </footer>
        </div>
      </body>
    </html>
  `;
}

export async function shareConconiProtocolAsPdf(
  protocol: AerobicConconiProtocol,
  trainerId = "trainer"
): Promise<void> {
  try {
    const html = await generateConconiProtocolPdfHtml(protocol, trainerId);
    const { uri } = await Print.printToFileAsync({
      html,
      base64: false,
    });

    const isAvailable = await Sharing.isAvailableAsync();
    if (isAvailable) {
      await Sharing.shareAsync(uri, {
        UTI: ".pdf",
        mimeType: "application/pdf",
        dialogTitle: `${protocol.title} - ${protocol.studentName} - PDF`,
      });
    } else {
      Alert.alert("PDF Gerado", `Arquivo salvo em: ${uri}`);
    }
  } catch (error) {
    Alert.alert(
      "Erro ao Gerar PDF",
      error instanceof Error ? error.message : "Não foi possível gerar o PDF do protocolo aeróbio."
    );
  }
}
