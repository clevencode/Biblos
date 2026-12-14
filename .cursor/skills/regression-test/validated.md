# Comportamentos validados (contrato de não-regressão)

Cada linha é um comportamento entregue e aceite (sem objeção do utilizador).
Não mudar sem pedido explícito; se um pedido o mudar, atualizar a linha.
Formato: `data · área · comportamento · commit`.

## Leitor da Bíblia
- 2026-12-01 · marcas · Marcar/desmarcar versículo não trava o scroll a seguir (quota e atividade em idle, sem re-render síncrono do App) · 3e60390
- 2026-12-01 · carregamento · Trocar de separador a meio do carregamento de um capítulo retoma o pedido ao voltar (sem barra de carga infinita) · 4becba9
- 2026-12-01 · carregamento · Livros S21 em cache em memória (LRU 4): sem fetch/JSON.parse duplo por capítulo nem no prefetch · 4becba9
- 2026-12-01 · leitor · Tipografia, tema resolvido e hero do livro vivem em hooks próprios; prefs lidas 1× por montagem · 4becba9
- antes de 2026-12-01 · versões · Troca S21/HT98/APOC transacional; HT98 offline sem parse de 8 MB no arranque · b12f00b
- antes de 2026-12-01 · controlos · Controlos escondidos não recebem toques (✕ do retorno ao histórico) · 574477a

## Tema
- 2026-12-01 · tema · Só Clair / Sombre / Système, com as cores originais (teste azul-petróleo revertido a pedido) · f9a2f02

## Arranque
- 2026-12-01 · boot · Splash/ecrã nunca ficam presos: passos de boot não bloqueiam o render, erro esconde a splash, teto de 5 s · 770ca9f
- 2026-12-01 · boot · Ecrã de arranque com « BIBLOS » que só aparece com a fonte pronta e sai com fade · 770ca9f
  - 2026-12-01 · alterado a pedido: logo na mesma fonte da marca do cartão de partilha (Unbounded 900, sem tracking), um só ficheiro em public/fonts para os dois
  - 2026-12-01 · alterado a pedido (cold loading): o logo fica até ao 1.º conteúdo do leitor (capítulo, gate offline, erro ou nota do dia), com barra de carga só após 800 ms; splash nativa continua a sair no shell pronto (teto 5 s), logo com teto de 10 s; fora do leitor sai logo
- 2026-12-01 · nativo · Cores nativas de arranque seguem claro/escuro do sistema (values-night) · 770ca9f

## Superfície de leitura (pendente de validação do utilizador)
- 2026-12-01 · scroll · Fechar o painel do versículo (após marcar/desmarcar) não faz saltar o scroll no fim do capítulo: espaço `--verse-tail-hold` entra quando a clearance sai e é aparado fora do ecrã
- 2026-12-01 · renders · Selecionar/fechar versículo só re-renderiza os versículos que mudam (`hasSelection` só com intervalo de deep link)
- 2026-12-02 · scroll · Por frame de scroll só corre o barato (cabeçalho compacto, chrome, foco); aparar `--verse-tail-hold` e o versículo do topo para o motor correm quando o scroll pára (120 ms) — sem estilo/layout síncronos por frame
  - 2026-12-02 · alterado a pedido (ainda travava no fim do capítulo em tela cheia): legado removido do scroll — « esconder o chrome ao rolar » (locks, flushSync, `chromeHidden` na store/App, CSS `.is-chrome-hidden`) e a âncora do versículo do topo para o motor (ninguém a lia); por frame só cabeçalho compacto + foco; aparar `--verse-tail-hold` só quando o scroll pára e só se existir
- 2026-12-02 · tela cheia · Pill « Chapitre suivant » mostrado/escondido no DOM pelo IntersectionObserver (sem re-render do leitor), com histerese de 80 px (aparece quando o último versículo entra no ecrã, esconde só 80 px abaixo da borda)
- 2026-12-02 · áudio · Tempo do áudio numa store própria (`useAudioTimeStore`): os ticks só re-renderizam a pill do áudio, não o leitor; MediaSession sem re-sync por tick
- 2026-12-02 · áudio · Streaming: o catálogo vem do RSS com o URL direto do CDN (sem o redirecionamento do anchor.fm), em HTTPS, com timeout de 10 s e o último catálogo bom em reserva (servidor e cache da Vercel); no aparelho fica o último catálogo bom; se falhar no arranque, o play continua ativo e o toque pede-o de novo (também ao voltar a rede)
- 2026-12-03 · surlignages · Fluxo « Retourner à Surlignages »: pill [‹ | ›] ao lado da barra (mesma linha e altura) salta para a marca anterior / seguinte na ordem da lista (mais recente primeiro), com foco no versículo; ‹ desativado na primeira, › na última; a barra de retorno continua a voltar à lista; marca desmarcada a meio → › segue para a que ficou no lugar
  - 2026-12-07 · alterado a pedido (refinar UX): com uma só marca (sem ‹ nem › possíveis) a pill não aparece e a barra ocupa a linha toda
- 2026-12-07 · rodapé · Cada fluxo só mostra os seus botões em baixo (regra única `readerBottomScope`): no Partager não aparecem « Retourner à … », retorno ao plano nem skips ‹ › (capítulo ou marcas); no painel do versículo só [Marquer | Partager]; com qualquer overlay do leitor aberto (seletor de passagem, pesquisa, menu, Histórico, Surlignages) sem barras de retorno, skips, ▶ nem o menu ≡ flutuante (▶ via `.has-reading-controls`, ≡ via `readingControlsShown`)
- 2026-12-13 · tipografia · Fonte da interface: Activ Grotesk quando instalada no aparelho (uso pessoal), senão Hanken Grotesk Variable servida da app e pré-carregada; a mesma pilha no CSS (`--font-ui`), nos cartões de partilha (canvas) e no ecrã de erro; Outfit removida; fontes de leitura da Bíblia sem mudança
- 2026-12-14 · IA · Prompt abrangente e fiel às Escrituras (texto simples, sem JSON); resposta em streaming (NDJSON) com botão « parar » no lugar de enviar (o texto parcial fica com « Réponse interrompue », o servidor cancela o modelo); pill da pergunta → Copier / Modifier (a edição substitui essa troca e as seguintes, também no histórico gravado); pergunta nova sobe ao topo, sem seguir cada token; render 1×/frame; chips derivados das citações do texto
- 2026-12-14 · IA · Memória da IA: hábitos de leitura guardados por dia para sempre (além das 300 leituras do journal), sincronizados; a IA recebe o retrato (dias, séries, média, período do dia, dias da semana, testamentos, livros lidos/terminados, meses, anos) e as notas que ela própria retém (`[[mémoire: …]]`, nunca visíveis no ecrã, nem a meio do streaming; `[[oublier: id]]`); só com « Personnaliser » ligado; na gaveta da IA « Mémoire de l’IA » mostra o retrato e as notas, cada uma apagável, e « Tout oublier » (em todos os aparelhos)
- 2026-12-14 · cartões · Flashcards reimplementados: no painel do versículo a pill é [Marquer | Carte | Partager] — « Carte » cria / retira o cartão da seleção (ícone cheio, aviso curto, confirmação ao retirar um cartão já revisto); versículos com cartão têm o marcador no texto; secção « Cartes » no menu: resumo, « Réviser (N) », grupos À revoir / Plus tard com estado e menu (abrir na Bíblia, recomeçar, retirar); revisão FSRS (ts-fsrs): referência → « Indice » (primeiras letras) → « Afficher le verset » → 4 notas com o próximo intervalo; teclado Espaço / H / 1–4; cartão que volta em ≤ 20 min fica na sessão; até 10 novos por sessão; sincronizado entre aparelhos (só referência + estado, nunca o texto)
- 2026-12-14 · IA · histórico gravado no momento do pedido: a pergunta aparece logo no histórico (pendente); resposta / parada (parcial marcada « interrompue ») / erro completam-na; pedido sem geração viva (app fechada) → « Réponse interrompue » + Réessayer; Réessayer tira a troca falhada e pergunta de novo; conversa apagada a meio pára a geração e não é recriada; demo não grava. Teste: `npm run test:ai-study`.
- 2026-12-14 · IA · gaveta da IA: « Données et mémoire » sai da lista e passa a um segundo ecrã na mesma gaveta (linha com › e estado « Personnalisation activée/désactivée »; ecrã com ‹ Retour, sem botão « + »; voltar do Android / Escape regressa à lista e devolve o foco à linha; fechar a gaveta volta ao início) com personalização, « Ce que l’IA voit », memória e nota de privacidade
- 2026-12-14 · IA · tipografia das respostas: Fraunces (tamanho óptico automático) a 17px no telemóvel / 18px em ecrãs largos, entrelinha 1.6, ≤ 66 caracteres por linha, títulos 600 equilibrados; pergunta, chips de referência e « Réponse interrompue » ficam na fonte da interface; Fraunces do leitor usa o mesmo ficheiro (peso + opsz)
- 2026-12-14 · IA · coluna de texto do ecrã IA = a do leitor bíblico: mesmas margens (14px no telemóvel) e mesma largura e posição em ecrãs largos (--bible-reader-max-w menos o recuo); barra de topo e de mensagem alinhadas com ela
- 2026-12-14 · IA · largura do texto no ecrã IA = a do texto bíblico: recuo interno de um versículo (10px + 0.1em) sobre a coluna do leitor → texto a ~26px da borda no telemóvel (como a Bíblia), barras de topo / mensagem a 14px (como o cromo do leitor); em ecrãs largos mesma coluna e posição
