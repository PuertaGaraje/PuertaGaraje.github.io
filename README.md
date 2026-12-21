# ✦ Dream Desk VR

Tu PC dentro de un lobby dreamcore en realidad virtual: una isla de azulejos en un mar que refleja el cielo, con nubes, arcos con portales de luz, una escalera a una puerta en el cielo, farolas, globos, mariposas, burbujas y una tele vieja. Te sientas en tu silla, frente a tu escritorio, y la pantalla de tu PC flota donde tú quieras. Todo se mueve con las manos.

Son dos apps:

| | Qué hace | Descarga |
|---|---|---|
| **Dream Desk para Quest** | El mundo VR. Ves y controlas tu PC. | `DreamDesk-Quest.apk` en [Releases](../../releases) |
| **Dream Desk para PC** | Comparte tu pantalla y aplica tus clics y teclas. | `DreamDesk.exe` en [Releases](../../releases) |

## Instalar

### En el PC (Windows)
1. Descarga `DreamDesk.exe` desde [Releases](../../releases) y ábrelo. Windows puede avisar “Windows protegió su PC” porque la app no está firmada: pulsa *Más información → Ejecutar de todas formas*.
2. Se abre una ventana con tu **código para los lentes** (por ejemplo `3HFN-SPSS`).
3. Pulsa **Compartir pantalla**, elige tu monitor principal y marca **Compartir audio del sistema**.

> Sin el .exe: instala Python 3, abre la carpeta `pc` y haz doble clic en `iniciar.bat`. Crea un acceso directo “Dream Desk” en el escritorio.

### En los Quest (una sola vez)
1. Activa el **modo desarrollador** de tus lentes desde la app Meta Horizon del móvil: *Dispositivos → tus lentes → Ajustes de los lentes → Modo desarrollador*.
2. Conecta los lentes al PC con el cable USB y acepta “Permitir depuración USB” dentro de los lentes.
3. Instala el APK con [Meta Quest Developer Hub](https://developers.meta.com/horizon/downloads/package/oculus-developer-hub-win/) (arrastra el archivo) o con `adb install DreamDesk-Quest.apk`.
4. En los lentes: **Biblioteca → Orígenes desconocidos → Dream Desk**.

Al abrirla entras directo a VR. La primera vez te pide el código de tu PC; escríbelo con el teclado que aparece y ya no te lo vuelve a pedir.

También funciona sin instalar nada: abre `https://puertagaraje.github.io/dreamdesk/` en el navegador de los Quest y pulsa **Entrar a VR**.

## Controles

| Mando | Acción |
|---|---|
| Gatillo apuntando a la pantalla | Clic (mantén pulsado para arrastrar) |
| **A** | Clic derecho |
| Stick | Scroll |
| **Botón lateral (agarre)** sobre cualquier cosa | **Agarrarla y moverla**: la pantalla, la silla, el escritorio, el PC, la taza, el peluche, la tele… |
| Agarre + stick arriba/abajo | Acercar o alejar lo que sostienes |
| Agarre + stick a los lados | Girarlo (la pantalla cambia de tamaño) |
| Agarrar con **las dos manos** | Estirarlo o encogerlo |
| Levantar el escritorio agarrado | Cambia su altura |
| **X** | Menú: Mundo, Puesto, Pantalla, Decorar |
| **Y** | Teclado virtual (con ñ, tildes y atajos) |
| **B** | Recentrar el escritorio donde estás |
| Sosteniendo una decoración + **A/X** | Quitarla |

Con **las manos** (sin mandos): pellizca (pulgar + índice) para hacer clic. Si pellizcas tocando algo, lo agarras.

En **Decorar** puedes añadir conejitos, ositos, tulipanes, lámparas de nube, estrella y luna, globos de corazón, tazas, fotos, teles viejas, setas y velas. Después las colocas donde quieras con la mano y se quedan guardadas.

## Cómo funciona

- `site/dreamdesk/` es la app VR (three.js + WebXR). GitHub Pages la publica en `puertagaraje.github.io/dreamdesk/` y Bubblewrap de Meta la empaqueta como APK.
- `pc/` es la app del PC (Python + aiohttp + pyautogui). Sólo escucha en `127.0.0.1`, así que nadie en tu red puede usarla.
- Los lentes y el PC se encuentran con el código de emparejamiento a través del servidor público de PeerJS. Después el video, el audio y el control viajan **directos y cifrados** entre los dos (WebRTC). Funciona en tu wifi y, normalmente, también fuera de casa.
- Cada `push` a `main` publica la web y compila el APK y el .exe (`.github/workflows/release.yml`). Si añades los secretos `ANDROID_KEYSTORE_B64` y `ANDROID_KEYSTORE_PASSWORD`, el APK lleva siempre la misma firma y cada versión nueva se instala encima de la anterior. Sin ellos, cada publicación lleva una firma nueva y hay que desinstalar la versión anterior antes de instalar la nueva.

## Problemas comunes

- **“No encuentro tu PC”**: revisa que la app del PC esté abierta y que el código coincida.
- **Se ve, pero el ratón no responde**: mira el pie de la ventana del PC. En Mac hay que dar permiso de *Accesibilidad*.
- **Va a tirones**: usa 720p o el modo “Fluido”, y conecta el PC al router por cable.
- **Varios monitores**: comparte el monitor principal; el ratón se coloca según ese monitor.
