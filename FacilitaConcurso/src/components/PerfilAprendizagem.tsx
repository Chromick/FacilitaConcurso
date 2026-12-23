"use client";

import {
  frasesDoPerfil,
  type Confianca,
  type Metrica,
  type PerfilAprendizagem as Perfil,
  type Recomendacao,
} from "@/lib/perfil";

/**
 * "Como você aprende" — medição, não rótulo. Cada número mostra a
 * amostra (n) e a confiança; sem amostra, a tela diz que ainda não dá
 * para medir. Gráficos são barras em CSS, sem lib nova.
 */

const CONFIANCA_STYLE: Record<Confianca, string> = {
  baixa: "bg-[#FFF6D8] text-[#9a6b00]",
  media: "bg-sky-100 text-sky-800",
  alta: "bg-emerald-100 text-emerald-800",
};

function Selo({ metrica }: { metrica: Metrica<number> }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${CONFIANCA_STYLE[metrica.confianca]}`}>
      n={metrica.n} · confiança {metrica.confianca === "media" ? "média" : metrica.confianca}
    </span>
  );
}

function Barra({ valor, cor = "#0E7C66" }: { valor: number | null; cor?: string }) {
  return (
    <div className="h-2.5 flex-1 rounded-full bg-[#e3efec]">
      {valor !== null && (
        <div
          className="h-2.5 rounded-full transition-all"
          style={{ width: `${Math.max(0, Math.min(100, valor))}%`, background: cor }}
        />
      )}
    </div>
  );
}

function LinhaMetrica({
  rotulo,
  metrica,
  sufixo = "%",
  detalhe,
}: {
  rotulo: string;
  metrica: Metrica<number>;
  sufixo?: string;
  detalhe?: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
      <span className="w-44 shrink-0 text-sm text-slate-700">{rotulo}</span>
      <Barra valor={sufixo === "%" ? metrica.valor : metrica.valor === null ? null : Math.min(100, metrica.valor)} />
      <span className="w-16 shrink-0 text-right text-sm font-bold text-[#14213D]">
        {metrica.valor === null ? "sem dado" : `${metrica.valor}${sufixo}`}
      </span>
      <Selo metrica={metrica} />
      {detalhe && <span className="w-full text-xs text-slate-500 sm:w-auto">{detalhe}</span>}
    </div>
  );
}

const ACAO_LABEL: Record<Recomendacao["acao"]["tipo"], string> = {
  revisar: "Ir revisar",
  "praticar-materia": "Praticar agora",
  "resumo-topico": "Escrever resumo",
  simulado: "Treinar no simulado",
  descansar: "Entendido",
};

export default function PerfilAprendizagem({
  perfil,
  recomendacoes,
  onAcao,
}: {
  perfil: Perfil;
  recomendacoes: Recomendacao[];
  onAcao: (recomendacao: Recomendacao) => void;
}) {
  if (!perfil.temDados) {
    const respostasPct = Math.min(100, Math.round((perfil.totalRespostas / 30) * 100));
    const revisoesPct = Math.min(100, Math.round((perfil.totalRevisoes / 10) * 100));
    return (
      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm sm:p-6">
        <h3 className="text-lg font-semibold text-[#14213D]">Como você aprende — ainda te conhecendo</h3>
        <p className="mt-1 text-sm text-slate-600">
          Nada de questionário de &quot;estilo de aprendizagem&quot;: aqui só entra o que você realmente fez.
          Responda algumas questões e revise alguns cards pra eu te conhecer — a primeira leitura confiável
          chega com umas 30 respostas e 10 revisões.
        </p>
        <div className="mt-4 space-y-3">
          <div>
            <div className="mb-1 flex justify-between text-xs text-slate-600">
              <span>Respostas registradas</span>
              <span className="font-semibold">{perfil.totalRespostas} de 30</span>
            </div>
            <Barra valor={respostasPct} />
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs text-slate-600">
              <span>Revisões de flashcards</span>
              <span className="font-semibold">{perfil.totalRevisoes} de 10</span>
            </div>
            <Barra valor={revisoesPct} cor="#FFC53D" />
          </div>
        </div>
      </section>
    );
  }

  const frases = frasesDoPerfil(perfil);
  const materiasMedidas = perfil.dominioPorMateria.filter((m) => m.dominio.n > 0);
  const topicosFracos = perfil.dominioPorTopico.slice(0, 5);

  return (
    <div className="space-y-6">
      {frases.length > 0 && (
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h3 className="text-lg font-semibold text-[#14213D]">O que os dados dizem</h3>
          <ul className="mt-3 space-y-2">
            {frases.map((frase) => (
              <li key={frase} className="flex gap-2 text-sm leading-6 text-slate-700">
                <span className="mt-1 text-[#0E7C66]">●</span>
                <span>{frase}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Frases geradas das suas métricas abaixo — cada número pode ser conferido, com amostra e confiança.
          </p>
        </section>
      )}

      {recomendacoes.length > 0 && (
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h3 className="text-lg font-semibold text-[#14213D]">Próximos passos, em ordem</h3>
          <div className="mt-4 space-y-3">
            {recomendacoes.map((rec) => (
              <div
                key={`${rec.titulo}-${rec.prioridade}`}
                className="flex flex-col gap-3 rounded-2xl border border-[#edf3f2] bg-[#F7FCFB] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold text-[#14213D]">{rec.titulo}</p>
                  <p className="mt-0.5 text-sm text-slate-600">{rec.porque}</p>
                </div>
                <button
                  onClick={() => onAcao(rec)}
                  className="shrink-0 rounded-full bg-[#0E7C66] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a6654]"
                >
                  {ACAO_LABEL[rec.acao.tipo]}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
        <h3 className="text-lg font-semibold text-[#14213D]">Domínio por matéria</h3>
        <p className="mt-1 text-xs text-slate-500">
          Acurácia ponderada por recência (resposta recente pesa mais; meia-vida de 14 dias).
        </p>
        <div className="mt-3 divide-y divide-[#edf3f2]">
          {materiasMedidas.length === 0 && (
            <p className="py-2 text-sm text-slate-600">Nenhuma matéria com respostas ainda.</p>
          )}
          {materiasMedidas.map((materia) => (
            <LinhaMetrica
              key={materia.subjectId}
              rotulo={materia.name}
              metrica={materia.dominio}
              detalhe={`vale ${materia.examQuestionCount} na prova${materia.acuraciaBruta !== null ? ` · bruta ${materia.acuraciaBruta}%` : ""}`}
            />
          ))}
        </div>
        {topicosFracos.length > 0 && (
          <>
            <h4 className="mt-5 text-sm font-semibold text-[#14213D]">Tópicos que mais pedem atenção</h4>
            <div className="mt-2 divide-y divide-[#edf3f2]">
              {topicosFracos.map((topico) => (
                <LinhaMetrica
                  key={`${topico.subjectId}:${topico.topicId}`}
                  rotulo={topico.topicName}
                  metrica={topico.dominio}
                  detalhe={topico.subjectName}
                />
              ))}
            </div>
          </>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h3 className="text-lg font-semibold text-[#14213D]">Formato e ritmo</h3>
          <div className="mt-3 divide-y divide-[#edf3f2]">
            <LinhaMetrica rotulo="Múltipla escolha" metrica={perfil.formato.multiplaEscolha} />
            <LinhaMetrica rotulo="Certo/errado" metrica={perfil.formato.certoErrado} />
            <LinhaMetrica rotulo="Tempo quando acerta" metrica={perfil.ritmo.tempoAcerto} sufixo="s" />
            <LinhaMetrica rotulo="Tempo quando erra" metrica={perfil.ritmo.tempoErro} sufixo="s" />
          </div>
          <p className="mt-3 text-sm text-slate-600">
            {perfil.ritmo.sinal === "pressa" &&
              "Sinal de pressa: seus erros vêm bem mais rápido que seus acertos."}
            {perfil.ritmo.sinal === "travamento" &&
              "Sinal de travamento: onde erra, você gasta bem mais tempo que nos acertos."}
            {perfil.ritmo.sinal === "equilibrado" && "Ritmo equilibrado entre acertos e erros."}
            {perfil.ritmo.sinal === null &&
              "Ritmo ainda sem amostra suficiente de tempo medido (precisa de 5+ acertos e 5+ erros com tempo registrado)."}
          </p>
        </section>

        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h3 className="text-lg font-semibold text-[#14213D]">Retenção real</h3>
          <div className="mt-3 divide-y divide-[#edf3f2]">
            <LinhaMetrica rotulo="Retenção geral" metrica={perfil.retencao.geral} />
            {perfil.retencao.porFaixa.map((faixa) => (
              <LinhaMetrica key={faixa.faixa} rotulo={faixa.rotulo} metrica={faixa.retencao} />
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Fração das revisões em que você lembrou (bom/fácil), pela faixa de intervalo em que o card voltou.
            {perfil.retencao.revisoesSemIntervalo > 0 &&
              ` ${perfil.retencao.revisoesSemIntervalo} revisão(ões) antiga(s) sem intervalo registrado entram só na geral.`}
          </p>
          {perfil.retencao.lapsesPorMateria.some((m) => m.lapses > 0) && (
            <p className="mt-2 text-sm text-slate-600">
              Onde você mais esquece:{" "}
              {perfil.retencao.lapsesPorMateria
                .filter((m) => m.lapses > 0)
                .slice(0, 3)
                .map((m) => `${m.name} (${m.lapses} esquecimento${m.lapses === 1 ? "" : "s"})`)
                .join(" · ")}
              .
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h3 className="text-lg font-semibold text-[#14213D]">Consistência</h3>
          <p className="mt-2 text-sm text-slate-600">
            Dias ativos: <strong className="text-[#14213D]">{perfil.consistencia.diasAtivos14} de 14</strong> nas
            últimas duas semanas · <strong className="text-[#14213D]">{perfil.consistencia.diasAtivos30} de 30</strong>{" "}
            no último mês.
          </p>
          <div className="mt-3 divide-y divide-[#edf3f2]">
            {perfil.consistencia.porPeriodo.map((periodo) => (
              <LinhaMetrica
                key={periodo.periodo}
                rotulo={`Acerto de ${periodo.rotulo}`}
                metrica={periodo.acuracia}
                detalhe={perfil.consistencia.melhorPeriodo === periodo.periodo ? "seu melhor período medido" : undefined}
              />
            ))}
          </div>
          {perfil.consistencia.melhorPeriodo === null && (
            <p className="mt-2 text-xs text-slate-500">
              Melhor período só é apontado com 10+ respostas nele — sem isso seria chute.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-[#d7eae6] bg-white p-5 shadow-sm">
          <h3 className="text-lg font-semibold text-[#14213D]">Tendência</h3>
          <div className="mt-3 divide-y divide-[#edf3f2]">
            <LinhaMetrica rotulo="Últimos 7 dias" metrica={perfil.tendencia.ultimos7} />
            <LinhaMetrica rotulo="7 dias anteriores" metrica={perfil.tendencia.anteriores7} />
          </div>
          <p className="mt-3 text-sm text-slate-600">
            {perfil.tendencia.delta.valor === null
              ? "Sem respostas nas duas janelas para comparar ainda."
              : perfil.tendencia.delta.valor > 0
                ? `Subindo ${perfil.tendencia.delta.valor} pontos percentuais.`
                : perfil.tendencia.delta.valor < 0
                  ? `Caindo ${Math.abs(perfil.tendencia.delta.valor)} pontos percentuais — pode ser matéria nova, cansaço ou pressa; os outros cards ajudam a separar.`
                  : "Estável entre as duas janelas."}
          </p>
          {perfil.simulados.total > 0 && (
            <p className="mt-2 text-sm text-slate-600">
              Simulados registrados: {perfil.simulados.total}
              {perfil.simulados.ultimaAcuracia !== null && ` · último com ${perfil.simulados.ultimaAcuracia}% de acerto`}.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
