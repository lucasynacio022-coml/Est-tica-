# Dr. Eryck Guimarães — site

Site estático (HTML + CSS + JS, sem build) da Clínica Lapidar, com um **hero 3D 360°**:
uma modelo 3D com linhas de expressão (testa, glabela e pés de galinha) que, conforme a
pessoa rola a página, gira 360° e recebe a "aplicação" de toxina botulínica — as linhas
somem e a pele fica lisa no final. Também dá para arrastar a cabeça para girar.

## Rodar localmente

```bash
npx live-server --port=8080   # ou: python3 -m http.server 8080
```

Abra http://localhost:8080. O 3D precisa de um navegador com WebGL 2; sem ele aparece
uma imagem estática (`assets/img/hero-3d.webp`).

## Publicar

É só subir a pasta na Vercel (ou Netlify, GitHub Pages…). `vercel.json` define cache e
`.vercelignore` deixa de fora as pastas de desenvolvimento.

## Estrutura

| Caminho | O que é |
| --- | --- |
| `index.html` | Página (textos, seções, SEO, dados estruturados) |
| `css/styles.css` | Estilo (preto + dourado, Montserrat + Playfair Display) |
| `js/main.js` | Menu, modais de agendamento via WhatsApp, galeria, simulador reológico, ligação rolagem → 3D |
| `js/hero3d.js` | Cena 3D (three.js): pele, cabelo, olhos, rugas e pontos de aplicação, tudo em shader procedural |
| `assets/models/bust.glb` | Modelo 3D do busto (560 KB, meshopt) |
| `vendor/three/` | three.js r187 (MIT) servido localmente |
| `tools/` | Scripts que geram o modelo 3D |

Coisas fáceis de trocar:

- **WhatsApp:** `WA_NUMBER` em `js/main.js`.
- **Checkout do workshop:** `WORKSHOP_CHECKOUT_URL` em `js/main.js` (Kiwify/Hotmart/Stripe). Vazio = envia para o WhatsApp.
- **Cores da modelo:** `uSkin`, `uLip`, `uHair`, `uBrow`, `uBlush` em `js/hero3d.js`.
- **Velocidade do efeito:** altura de `.hero3d` em `css/styles.css` (340vh = mais rolagem para completar o giro).

## Regenerar o modelo 3D

O rosto foi gerado a partir da malha base e dos *targets* do
[MakeHuman](https://github.com/makehumancommunity/makehuman) (licença **CC0**, uso comercial livre):

```bash
git clone --depth 1 --filter=blob:none --sparse https://github.com/makehumancommunity/makehuman mh
git -C mh sparse-checkout set makehuman/data
MH_DATA=mh/makehuman/data npm run model   # precisa de python3 + numpy, Blender 4 e npm i
```

`tools/build_head.py` aplica as proporções (mulher ~35 anos, traços brasileiros) e
`tools/blender_bust.py` corta o busto, suaviza a malha e assa a oclusão ambiente nas cores dos vértices.

## Aviso

A modelo é uma ilustração 3D, não uma paciente real. O site mantém o aviso
"Ilustração 3D meramente ilustrativa. Os resultados variam conforme cada paciente".
