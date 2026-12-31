# Typing Race

Juego de mecanografía estilo Ratatype con práctica en solitario y salas online. Todos escriben el mismo texto y ven el cursor de los demás, con su nombre, dentro del texto.

- **Fragmentos literarios (dominio público):** además de los textos propios, el banco incluye pasajes de Cervantes (*Don Quijote*), Clarín (*La Regenta*), Horacio Quiroga (*A la deriva*), Lewis Carroll (*Alice*), Jane Austen (*Orgullo y prejuicio*), Charles Dickens (*Historia de dos ciudades*), Herman Melville (*Moby-Dick*), Mary Shelley (*Frankenstein*), Arthur Conan Doyle (*Sherlock Holmes*) y Stevenson (*La isla del tesoro*). Se tomaron de Project Gutenberg y Wikisource, y solo se adaptó la puntuación al teclado (comillas rectas, guion simple en lugar de raya, sin cursivas). La fuente de cada texto está como comentario en `shared/src/texts/`. Solo se incluyen obras de dominio público: no se pueden copiar fragmentos de libros con derechos de autor vigentes.
- **Modos:** Carrera (gana quien termina primero) y Tiempo (30, 60 o 120 s, gana quien escribe más).
- **Textos:** español e inglés, en tres niveles (principiante, intermedio, avanzado). Cada texto dura unos 5 minutos a la velocidad típica del nivel (unos 650, 1000 y 1300 caracteres). Están en `shared/src/texts/`.
- **Escritura:** los aciertos van en verde y un fallo se marca en rojo. Con "Al equivocarte" eliges cómo corregir (en una sala lo elige el anfitrión):
  - **Ratatype** (por defecto): el fallo se marca en rojo y no avanza, pero no hace falta borrar: basta con escribir la letra correcta.
  - **Borrar para corregir:** tras un fallo hay que pulsar retroceso para seguir.
  - **EdClub:** un fallo no te frena. La letra mala queda en rojo y el cursor sigue. Si la borras y la escribes bien, queda en **amarillo**; lo que aciertas a la primera queda en **verde**. Solo se admite un fallo pendiente: un segundo fallo no avanza hasta que corrijas el primero. Retroceso borra hacia atrás, pero nunca más allá del primer fallo, y el texto solo termina cuando todo está corregido.
- **Online (salas públicas):** el botón **Jugar online** del inicio te mete en la sala pública en espera con más gente, o crea una si no hay ninguna, así que no hace falta compartir códigos. En la sala pública cada jugador pulsa **Estoy listo**. La partida arranca cuando todos están listos (mínimo 2 jugadores) o sola a los 30 s si hay 2 o más y alguien no confirma. Si cambian los ajustes, todos vuelven a confirmar. Al terminar vuelven al lobby para la revancha. Una sala pública también se puede compartir por enlace para invitar a un amigo. El inicio muestra cuántos jugadores hay en línea.
- **Chat general:** botón 💬 flotante disponible en todas las pantallas (inicio, práctica y salas). Es un único canal para todos los conectados, no depende de la sala. Muestra cuántas personas hay en línea. Tus mensajes van a la derecha y los de los demás a la izquierda. El nombre aparece arriba solo cuando escribe otra persona, una vez por grupo de mensajes seguidos, y cada burbuja lleva su hora. La primera vez pide tu nombre. El botón cuenta los mensajes nuevos. Hasta 200 caracteres por mensaje, 5 mensajes cada 5 s, y quien se conecta ve los últimos 100 (el historial vive en la memoria del servidor y se borra al reiniciarlo). Se cierra solo al empezar una partida para no quitarte el teclado.
- **Podio y marcador de la sala:** al terminar cada partida, en salas privadas y públicas, aparece un podio animado (el 2.º a la izquierda, el 1.º al centro y el 3.º a la derecha, con trofeo) y una tabla con el marcador acumulado. Cada partida reparte puntos por puesto: 1.º 10, 2.º 7, 3.º 5, 4.º 4, 5.º 3, 6.º 2 y el resto 1 (`POINTS_BY_RANK` en `shared/src/constants.js`). Los puntos de la partida se suman con animación sobre el total anterior. El marcador sigue mientras la sala esté abierta, se ve también en el lobby y quien sale de la sala pierde sus puntos. Con "reducir movimiento" activado en el sistema, no hay animación.
- **Poderes (solo en salas):** estilo Guitar Hero. El servidor marca algunas frases del texto como **doradas**: 5 palabras seguidas, con 10 a 18 palabras de descanso entre una y otra, iguales para todos. Quien escribe una frase dorada completa y sin ningún fallo gana un poder al azar entre los permitidos. Cada jugador resuelve las suyas por separado. Guardas un poder a la vez, y si ya tienes uno, la frase dorada no te da otro. Lo activas con **Enter** o con un clic en el aviso. Si fallas dentro de una frase dorada, se apaga para ti. El anfitrión puede desactivar los poderes o elegir cuáles entran. Los hechizos van contra el rival más cercano por delante de ti, o por detrás si vas primero.
  - Ventajas: ⏩ Salto (avanzas 12 caracteres), 🛡️ Escudo (15 s inmune a hechizos), ✨ Perdón (10 s en que los fallos se ignoran), 🔡 Modo fácil (10 s escribiendo en minúsculas y sin tildes; los signos como `. , ;` se saltan solos).
  - Hechizos: 🌫️ Niebla (al rival se le borra el texto que viene, 5 s), 🔀 Revoltijo (se mezclan las letras de sus próximas palabras, 7 s), 🧊 Congelar (no puede escribir 2,5 s), 🔴 Punto final (10 s en que debe teclear un `.` al terminar cada palabra, antes del espacio).
  - Para añadir uno nuevo, edita `shared/src/powers.js` y aplica su efecto en `client/src/pages/Room.jsx`.
- **Salas:** código de 4 letras o enlace `/sala/ABCD`, hasta 8 jugadores. El anfitrión elige los ajustes y la cuenta regresiva dura 3 s. Al terminar, todos vuelven al lobby para la revancha.

## Requisitos: Node con mise

Este proyecto fija Node en `mise.toml` (Node LTS).

```sh
mise install            # instala Node según mise.toml
mise exec -- npm install
```

Si activaste mise en tu shell (`eval "$(mise activate zsh)"`), puedes omitir `mise exec --` en los comandos.

- **Sonido:** botón 🔊 en la cabecera (inicio, práctica y sala) con tres ajustes personales: música, efectos y volumen. Se guardan en tu navegador y no dependen de la sala. Todo se sintetiza con Web Audio, sin archivos de audio.
  - La melodía va a su ritmo normal si escribes en tu promedio y se acelera hasta un 30 % si lo superas. Tu promedio es una media móvil de tus partidas (35 PPM mientras no haya historial).
  - Con una ventaja activa suena más dulce (más aguda, con eco y destellos). Bajo un hechizo suena más oscura (grave, áspera y en escala frigia).
  - Dentro de una frase dorada la música se ilumina muy levemente (el timbre se abre y aparece un destello suave); si fallas en ella, vuelve a lo normal.
  - Los cambios son graduales: el ambiente, el ritmo y el volumen se mezclan poco a poco, y la música entra y sale con fundidos.
  - **Poderes con icono y sonido propio:** al activarse un poder que te afecta (tu ventaja, un hechizo que recibes o lanzas, o un bloqueo) aparece un icono grande animado sobre la tarjeta, con el nombre y el detalle (quién lo lanzó, cuánto dura). Cada poder tiene su propia firma sonora: Salto sube de golpe, Escudo suena a golpe metálico, Perdón a destellos, Modo fácil a "nivel superado", Niebla a soplo de aire, Revoltijo a notas desordenadas, Congelar a hielo que se quiebra y Punto final a tres golpes graves. El hechizo que recibes suena más fuerte que el que lanzas. La animación se activa o desactiva en el panel 🔊 Sonido ("Animación de poderes"); el sonido depende de "Efectos". Con "reducir movimiento" en el sistema, el icono solo aparece y se desvanece, sin rebotes.
  - Cada acierto da un tic suave, un fallo suena como un tipeo malo, y hay avisos al ganar, usar o recibir un poder y al terminar.

**Se recuerdan tu nombre y tu última configuración.** La práctica en solitario guarda sus ajustes y las salas guardan los que usaste como anfitrión. Al crear una sala nueva, empieza con esos ajustes. Todo queda en `localStorage` del navegador.

## Desarrollo

```sh
mise exec -- npm run dev
```

- Cliente (Vite): http://localhost:5173
- Servidor (Express y Socket.IO): http://localhost:3001

Vite escucha en toda la red, así que otro dispositivo de tu wifi puede entrar con `http://<tu-ip>:5173`.

## Pruebas

```sh
mise exec -- npm test
```

## Producción y despliegue

```sh
mise exec -- npm run build
PORT=3000 mise exec -- npm start
```

Express sirve el cliente compilado y el servidor de sockets desde un único puerto (`PORT`, por defecto 3001). Para jugar en la red local, abre `http://<tu-ip>:3000` desde otro dispositivo.

### Render

El repositorio incluye `render.yaml` (Blueprint). En Render: **New → Blueprint**, elige el repositorio y confirma. Render usa:

- Build: `npm ci --include=dev && npm run build`
- Start: `npm start` (el servidor lee `PORT`, que Render define solo)
- Health check: `/health`
- Node: 24.24.0 (variable `NODE_VERSION`)

Las salas viven en memoria, así que debe haber una sola instancia. En el plan gratuito, Render duerme el servicio tras unos 15 minutos sin visitas: la primera visita tarda cerca de un minuto en despertarlo y se pierden las salas abiertas. Para otras plataformas (Railway, Fly.io), usa los mismos comandos de build y arranque.

## Estructura

| Carpeta   | Contenido |
|-----------|-----------|
| `shared/` | Motor de escritura (reglas, PPM, precisión), banco de textos y constantes. Lo usan cliente y servidor. |
| `server/` | Salas, reglas de partida, validación y sockets. El servidor decide el texto, la cuenta regresiva, el reloj y el ranking. |
| `client/` | Interfaz React: inicio, práctica en solitario, sala y tarjeta de escritura. |

## Ideas futuras

Modo Precisión, Muerte súbita, reconexión a una sala, estadísticas e historial.
