# Dr. Eryck Guimarães — site

Site estático (HTML + CSS + JS, sem build e sem bibliotecas) da Clínica Lapidar.

A abertura é um **retrato 3D** feito a partir das fotos de antes e depois: a foto é projetada
sobre uma malha com profundidade real (gerada a partir dos pontos do rosto), então o rosto
gira de verdade enquanto a pessoa rola a página. Ao mesmo tempo ele passa pelas quatro
etapas — **Antes do botox → 3 a 7 dias → 14 dias → Resultado final** — com pontos de aplicação
aparecendo na testa, na glabela e nos pés de galinha. Também dá para arrastar o rosto.

## Rodar localmente

```bash
python3 -m http.server 8080   # ou: npx live-server --port=8080
```

Abra http://localhost:8080. Sem WebGL 2 o site mostra as mesmas fotos em transição (sem o giro).

## Publicar

Suba a pasta na Vercel (ou Netlify, GitHub Pages…). `vercel.json` define cache e
`.vercelignore` deixa de fora o que não é do site.

## Estrutura

| Caminho | O que é |
| --- | --- |
| `index.html` | Página: textos, seções, SEO e dados estruturados |
| `css/styles.css` | Visual claro e editorial (marfim, nude, café; Fraunces + Manrope) |
| `js/main.js` | Menu, rolagem → retrato 3D, comparador antes/depois, modais de agendamento via WhatsApp, galeria, simulador reológico |
| `js/face3d.js` | Retrato 3D em WebGL 2 puro (malha com profundidade, troca de etapas, pontos de aplicação) |
| `assets/face/` | `stage-0..3.webp` (as 4 etapas), `depth.png` (profundidade 16 bits) e `points.json` (pontos de aplicação) |
| `assets/fonts/` | Fontes hospedadas no próprio site |
| `tools/build_face.py` | Gera `assets/face/` a partir de uma imagem com as 4 etapas lado a lado |

## Trocar a foto do retrato

```bash
pip install mediapipe opencv-contrib-python-headless scipy pillow
python3 tools/build_face.py nova-imagem.png face_landmarker.task [EDSR_x2.pb]
```

A imagem precisa ter as 4 etapas lado a lado, separadas por faixas brancas, com o rosto de
frente. O script alinha as fotos pelos pontos do rosto, corta as etiquetas de baixo, cria o
mapa de profundidade e os pontos de aplicação. O `EDSR_x2.pb` (opcional) amplia as fotos 2x.

## Coisas fáceis de trocar

- **WhatsApp:** `WA_NUMBER` em `js/main.js`.
- **Checkout do workshop:** `WORKSHOP_CHECKOUT_URL` em `js/main.js` (Kiwify/Hotmart/Stripe). Vazio = envia para o WhatsApp.
- **Velocidade do efeito:** altura de `.hero` em `css/styles.css` (420vh; maior = mais rolagem).
- **Quanto o rosto gira:** `16 * Math.sin(...)` em `updateHero()` (`js/main.js`), em graus.
- **Cores:** variáveis no topo de `css/styles.css` (`--ivory`, `--rose`, `--ink`…).
