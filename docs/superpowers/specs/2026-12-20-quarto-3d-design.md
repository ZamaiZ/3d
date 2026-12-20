# Quarto 3D fotorrealista, editável — Design

Data: 2026-12-20. Status: aguardando aprovação do Eduardo.

## Intenção

O Eduardo quer uma réplica 3D do próprio quarto, feita a partir de um vídeo e de 4 fotos, para **montar do jeito dele**: mover móveis, girar, trocar cores e materiais e ver como fica. O visual deve ser realista e caprichado, no mesmo padrão do projeto `Documents\wedding` (texturas geradas por código, sombras em camadas, luz de estúdio). A referência é o quarto como ele é hoje, com paredes de reboco, madeira de pinho envernizada, porcelanato branco e luz de lâmpada.

## Metas

- Cena Three.js (WebGL) navegável: órbita, zoom e passeio em primeira pessoa.
- Cômodo fiel: 3,5 m (frente e porta) × 3,6 m (laterais) × 2,8 m (pé-direito). Medidas tiradas com pés (sapato 42, ~29 cm) e portanto com ~5% de erro.
- Realismo por código, sem baixar nada: materiais PBR (albedo, normal, roughness, AO) gerados proceduralmente, luz de lâmpada e de janela, sombras suaves, oclusão ambiente, tone mapping filmico, grão e vinheta leves.
- Cada móvel é um objeto separado: arrastar no piso, girar em passos, trocar material e cor, ligar e desligar objetos pequenos.
- Salvar e carregar a disposição (localStorage + exportar/importar JSON).

## Não-metas

- Não é um escaneamento fotográfico nem uma malha vinda do vídeo.
- Sem modelos glTF nem texturas baixadas (abordagem 1 escolhida pelo Eduardo). Pode virar uma decisão futura, peça por peça.
- Sem a parte de trás da porta (corredor): só uma moldura com algo escuro e um pedaço de piso.
- Sem back-end, contas ou multiusuário.
- Sem física além de colisão simples entre móveis e paredes.

## Antimetas (falha mesmo que "funcione")

- Aparência de "plástico de CG": tudo liso, cores puras, quinas sem bisel.
- Móveis que não mexem ou que atravessam as paredes.
- Estilo diferente do wedding (sem o cuidado de luz e sombra).

## Restrições

- Windows, Node 22+, pnpm 10 (como no wedding). Stack: Vite + TypeScript + Three.js. React só se a interface (painel de móveis) pedir; a cena em si é Three puro.
- Roda em notebook comum: 60 fps em GPU integrada com qualidade média e uma opção "alta".
- Nada é baixado: texturas, formas e sons (se houver) vêm de código.
- A pasta do projeto é `Documents\3D`, hoje vazia.

## Abordagens consideradas

1. **Tudo por código (escolhida).** Three.js + texturas e geometrias procedurais. Controle total, coerente com o wedding, sem download. Custo: peças orgânicas (cadeira, ventilador) ficam mais simples.
2. **Código + modelos e texturas baixados.** Mais realismo nas peças complexas, mas exige autorização por download e pode misturar estilos.
3. **Escaneamento fotográfico (descartada).** Fiel, mas não se move e não separa os móveis.

O Eduardo escolheu a 1.

## Desenho

### Cena e câmera
- Unidade em metros. Origem no canto frontal esquerdo do piso; X ao longo da parede da frente (0 → 3,5), Z ao longo da lateral (0 → 3,6), Y para cima.
- Câmera de perspectiva, FOV ~60°, com órbita (padrão) e modo primeira pessoa (WASD + mouse) a 1,6 m. A câmera não atravessa paredes.
- Presets: "da porta" (como o Eduardo descreveu o layout), "canto da escrivaninha", "de cima".

### Casca do cômodo
- Piso: porcelanato branco de 60 cm, rejunte cinza de ~3 mm, leve variação de tom por peça e brilho com roughness ~0,25.
- Paredes: reboco desempenado com normal map de ruído fractal e marcas largas, manchas de umidade e mofo escuro nos cantos e no rodapé, rodapé cinza pintado.
- Teto: cinza, com emenda visível. Tom mais escuro e frio que as paredes.
- Janela na parede da direita: esquadria de alumínio, 2 venezianas nas pontas e 2 vidros com grade de ferro, ~1,2 × 0,9 m, peitoril a ~1,2 m, persiana tipo "double vision". Fora da janela, uma luz difusa de noite (a referência é noturna).
- Porta no meio da parede de trás: ~0,8 × 2,1 m, folha de madeira aberta para dentro, soleira com degrau, corredor escuro com um pouco de piso visível.
- Azulejo decorativo preto em "X" sobre branco na parede do guarda-roupa, na altura dele e um pouco acima, com ~0,8 m visíveis de cada lado.
- Tomadas e interruptor nas posições vistas nas fotos.

### Móveis (estimativas a confirmar)
- **Guarda-roupa** (esquerda): ~2,0 × 0,55 × 2,1 m, pinho avermelhado envernizado. 4 portas em cima, 4 embaixo e 8 gavetas, com almofadas nas portas e puxadores prateados. Veio de madeira procedural com nós.
- **Escrivaninha** (direita, lado da porta): ~1,4 × 0,65 m, tampo a 0,75 m, 3 gavetas na lateral, tom mel.
- **Cama:** colchão de solteiro ~0,9 × 1,9 m no chão, com colcha patchwork pastel (textura gerada em quadrados) e travesseiro preto. Cabeceira na parede da frente.
- Objetos: monitor 32" com moldura prata, teclado com mousepad, mouse com luz, ventilador de pé, cadeira de plástico preta, tapete felpudo bege (fio/"fur" simulado por shell ou normal), bacia rosa, garrafas, cabos. Cada um pode ser ligado e desligado.
- Modo "como está" (com a bagunça) e modo "limpo". O padrão é limpo.

### Luz e sombra
- Luz principal: lâmpada no centro do teto (ponto, quente, ~2700 K) com sombras suaves.
- Luz da janela: direcional fraca e fria, em cena noturna, e um HDRI gerado por código (gradiente + brilho) para o ambiente. Uma opção "dia".
- SSAO/GTAO, sombra suave (PCSS ou VSM), bloom leve na lâmpada e nas telas, tone mapping filmico, grão e vinheta.
- A luz da lâmpada e das telas "estoura" um pouco, como nas fotos.

### Edição
- Clicar seleciona. Arrastar move no piso, com snap opcional de 5 cm. Teclas Q/E giram 15°.
- Colisão simples por caixas: o móvel para na parede e não entra em outro móvel.
- Painel lateral: lista de objetos, ligar e desligar, cor e material (madeira, laca branca, preto etc.), reiniciar.
- Salvar e carregar a disposição (JSON).

### Estrutura de arquivos
```
Documents/3D/
  index.html
  package.json, vite.config.ts, tsconfig.json
  src/
    main.ts, scene.ts, renderer.ts, camera.ts, lights.ts, post.ts
    room/        (piso, paredes, teto, janela, porta, azulejo)
    furniture/   (guarda-roupa, mesa, cama, objetos)
    materials/   (texturas procedurais: madeira, reboco, porcelanato, tecido)
    editor/      (seleção, arrastar, colisão, painel, salvar)
  docs/superpowers/specs/ e plans/
```

### Testes e verificação
- Testes de unidade (Vitest) para colisão, snap e serialização do layout.
- Verificação visual: capturas em 3 câmeras de preset comparadas com as 4 fotos de referência.
- Medição de desempenho: FPS em qualidade média na GPU integrada.

## Deixado ao construtor

- Escolha exata entre PCSS e VSM, e entre SSAO e GTAO, conforme o desempenho.
- Resolução das texturas procedurais (sugestão: 2K para madeira e piso, 1K para o resto).
- Detalhes de interface do painel.
- Se vale usar React para o painel ou HTML simples.

## Calls minhas (a confirmar na leitura)

- Padrão "limpo" em vez de reproduzir a bagunça de roupas.
- Noite como padrão, porque as fotos e o vídeo são noturnos, com "dia" opcional.
- Medidas dos móveis são estimativas pelas fotos; o Eduardo ajusta depois.
- Colisão por caixa em vez de física real.

## Atualizações após a primeira versão (2026-12-20)

- Cama é de **casal** (colchão 1,38 × 1,88 m), não de solteiro.
- Escrivaninha maior (1,9 × 0,7 m) e o **computador (monitor, teclado e mouse) acompanha a mesa** ao mover e girar (`attachedTo`).
- **Sem clutter**: bacia, copos, garrafas, cabo e roupas foram removidos, e o modo "como está" deixou de existir.
- **Porta**: soleira de granito a 0,28 m do piso do quarto, dois degraus de mármore na frente, moldura marrom escura, porta sanfonada recolhida e corredor com paredes alaranjadas e forro de madeira.
- Sem testes automatizados (pedido do Eduardo); verificação feita no navegador contra `reference/`.
