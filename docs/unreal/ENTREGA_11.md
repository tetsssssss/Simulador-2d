# Entrega 11/30 · Iluminação interna do NHL

Uma luz mais vertical e com fonte mais ampla encurta e suaviza as sombras dos atletas. A luz de preenchimento, levemente fria, ilumina pelo lado oposto sem projetar outra sombra. O preset é aplicado só ao NHL; `-SALegacyNhlLight` restaura a iluminação anterior. Geometria, câmeras, regras e replay permanecem iguais.

## Validação

- Toronto x Boston, câmera lateral, 1º período a 19:38, duas capturas nativas 1280 × 720 comparadas no mesmo enquadramento.
- Na região livre de gelo (amostra espaçada de 2.250 pixels), a luma em escala 0–255 passou de 211,2 a 216,2; zero pixels com os três canais ≥ 250 nas duas amostras. A comparação visual confirmou linhas legíveis e sombras mais curtas. Não é medição global de exposição ou de contraste do disco.
- Log confirmou preset novo apenas quando habilitado e manteve oito módulos, duas balizas, 58 painéis e 34 placas de vidro.
- Editor Unreal 5.8 Win64 compilado; 18 testes MatchBridge e relay aprovados. ZIP cumulativo sobre `11f2592`, não instalador; sem cook nem medição de FPS.
