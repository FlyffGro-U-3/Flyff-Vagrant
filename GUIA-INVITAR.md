<!-- coderabbit-ai-generated:v1 -->

# Flyff Vagrant: publicar y usar INVITAR

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:444b53a8f7e5658134f62bf49d5e627e6c93b881f898b9d520e3dc2702a7f9f1 -->

Cada jugador abre la web o la PWA con su propio personaje. El teléfono anfitrión coordina la posición de los jugadores, el daño a monstruos, los eventos de Madrigal, el chat y las transferencias durante la partida. La sala admite **1 anfitrión + 31 invitados**. El progreso y la mochila se guardan en **IndexedDB de cada dispositivo**. El puente y el respaldo privado son servicios separados.

### TRADE, Party y Chat global

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:c210ebd1f16086fab1e5bdf2f9a7c2a686e772cf778f70b79c71b50c79fdbea6 -->

Actualiza el juego antes de invitar: todos los integrantes de una sala necesitan la misma versión para acordar el botín de eventos.

Entra a la misma sala y abre **TRADE**. Arrastra **TRADE** o **Party** al nombre de tu amigo, o pulsa el modo y luego su nombre. El invitado tiene 10 segundos para aceptar. Party admite a los 32 jugadores de la sala y da EXP ×2 sin acumular el bono de sala.

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:9d60ec32ed251184b6d88a317c9f33dfb54c4e641ee7d8d14e4183079693f217 -->

En TRADE, desequipa primero las piezas que quieras pasar. Al marcar o desmarcar un objeto, la mesa se actualiza para los dos jugadores. Para ofrecer hasta 1.000.000 Zen, escribe el importe y pulsa **Colocar Zen**. La mochila sigue siendo privada. El indicador verde muestra quién aceptó. Las dos personas deben aceptar la misma oferta; si cambia, las dos confirman otra vez. Si hubo un cierre mientras se guardaba, vuelve a una sala del anfitrión original desde su mismo navegador para recuperar la decisión; conserva los datos de ambos dispositivos.

En la web y la PWA, el inventario y el Zen se actualizan cuando ambas ventanas usan la misma base local. Si cambias de origen, de perfil del navegador o de dispositivo, utiliza el respaldo de cuenta o exporta e importa tu partida. GitHub guarda el código del juego.

<!-- /coderabbit-ai-generated:v1 -->

La nube abre el chat global. Los mensajes son públicos y se conservan hasta 15 minutos en el puente; el nombre es el del personaje local y no acredita una identidad. Si eliges **Enviar solo a la sala**, los mensajes viajan por la sala y también funcionan sin Internet con WebRTC.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:687603ba1e65a43cb20323eed3fd96e7e10a940dfdf29b7819ab5928c12c1955 -->

Para activar el chat global en un puente ya instalado, vuelve a publicar el Worker con `npx --yes wrangler@4.169.0 deploy --config signaling/wrangler.jsonc` desde la raíz del repositorio actualizado. Usa la misma cuenta y el mismo Worker **flyff-vagrant-invite**. Comprueba que `/api/chat/global` responda con JSON. El chat global usa solicitudes del Worker mientras el panel está abierto o juegas en una sala online visible.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

## 1. Configurar el puente para jugar desde otros países

1. Acepta el PR en GitHub. Clona o actualiza el repositorio y abre una terminal en su carpeta raíz.
2. Con Node.js instalado, entra en tu cuenta de Cloudflare y ejecuta:

   ```sh
   npx --yes wrangler@4.61.1 login
   npx --yes wrangler@4.61.1 deploy --config signaling/wrangler.jsonc
   ```

   El archivo ya registra el Durable Object que separa las salas y los invitados. Usa el Worker de este repositorio: el fragmento anterior guardaba las salas en un `Map` y compartía una sola oferta entre invitados; ese protocolo no es compatible con esta versión.

3. Copia el **origen completo** mostrado por Wrangler, por ejemplo `https://flyff-vagrant-invite.TU-SUBDOMINIO.workers.dev`. El ejemplo contiene un marcador: debes usar la URL real de tu cuenta. `https://workers.dev` por sí sola no es la URL de un Worker.
4. En el repositorio de GitHub, entra en **Settings → Secrets and variables → Actions → Variables → New repository variable**. Crea **VITE_INVITE_SIGNAL_URL** con ese origen, sin rutas. Si publicas el juego en otro dominio, agrega ese origen exacto a `GAME_ORIGINS` en `signaling/wrangler.jsonc` y vuelve a desplegar el Worker. Para GitHub Pages se indica el origen, sin `/FlyffGroup-OnOff/`.
5. Si vas a jugar desde redes móviles, entre países o desde redes de empresa, habilita **TURN** en el panel **Realtime → TURN** de Cloudflare. Crea una clave TURN, y guarda por separado su identificador y su token en Cloudflare con:

   ```sh
   npx --yes wrangler@4.61.1 secret put TURN_KEY_ID --config signaling/wrangler.jsonc
   npx --yes wrangler@4.61.1 secret put TURN_API_TOKEN --config signaling/wrangler.jsonc
   ```

   Introduce cada valor cuando Wrangler lo pida. El Worker entrega credenciales temporales; el token no va en el juego ni en GitHub Pages. TURN puede usar ancho de banda facturable. Los canales directos no pasan tráfico de partida por el Worker; si se necesita TURN, el tráfico cifrado sí pasa por el relé. [Guía del Worker](https://developers.cloudflare.com/durable-objects/) · [Guía de credenciales TURN](https://developers.cloudflare.com/realtime/turn/generate-credentials/).

6. En GitHub, abre **Actions → Deploy GitHub Pages → Run workflow**. Espera a que termine. Cada jugador debe abrir la nueva publicación o actualizar su PWA. El navegador conserva sus cuentas locales si se mantiene el mismo origen y no se eliminan sus datos.

## 2. Jugar online por código

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:e56e5d47171af4b6afdd84c2e1659bf602250644b12b9b430768a4d499ffd82a -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:0e1a73cf3709977249464b4f2d4baccdea379498c9471d5740f9cc2562cb5a97 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:75540a879d99991c8f9086fbe6112678839b9d422a7f61c5ca15dadc067d9782 -->

1. Entra con tu personaje → **System → Crear Sala → Crear sala Online**. Deja marcada la opción **Mostrar en Salas Públicas** si quieres que aparezca tu personaje en la lista. Puedes poner contraseña u omitirla.
2. Pulsa **Crear sala**. Si la publicaste, la contraseña protege la entrada por la lista; el código o enlace da acceso directo. Si no la publicaste y pusiste contraseña, comparte la contraseña por separado.
3. El invitado puede entrar desde **System → Salas Públicas → Online** o **System → Unirme con código → Online**. El código tiene 24 dígitos, incluidos los ceros iniciales.

<!-- /coderabbit-ai-generated:v1 -->

Una instalación existente del puente debe publicar la nueva versión del Worker. Desde la raíz de Flyff-Vagrant actualizada, ejecuta `npx --yes wrangler@4.169.0 deploy --config signaling/wrangler.jsonc --keep-vars`. El endpoint `/api/invite/rooms` debe devolver `"roomDirectoryVersion":2`.

<!-- /coderabbit-ai-generated:v1 -->
4. Comprueba que se muestre **2/32** o el número correspondiente. Los invitados aparecen en el mapa del anfitrión. Para combatir juntos, manténganse en la misma región y cerca de los monstruos; los aliados cercanos reciben sus propias recompensas y la sala activa EXP ×2. Al alejarse a otra región se puede seguir jugando localmente.
5. **Salir del grupo** afecta solo al invitado. **Cerrar sala** cierra la habitación para todos. Si el anfitrión pierde conexión, los demás vuelven a la partida local tras detectar la desconexión; el anfitrión debe crear otro código para continuar en grupo.

<!-- /coderabbit-ai-generated:v1 -->

## 3. Jugar sin Internet en la misma red Wi-Fi

Instala y abre el juego al menos una vez con Internet y espera a que termine la descarga para usarlo sin conexión.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:3044f6cde774b896423bc71d3e50634f6e0c7c702586df86a78b236aeaabdc0d -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4c4d8d60690f9dbf35c4a8cc1508482aea414fe801627559c393de13c7026209 -->

1. Conecta los dispositivos a la misma Wi-Fi o punto de acceso. El anfitrión pulsa **System → Crear Sala → Crear sala Offline**, pone una contraseña si quiere y pulsa **Crear sala**.
2. Si usan el mismo servidor del juego con `MU_LAN_DISCOVERY=1`, aparece en **System → Salas Públicas → Offline · Wi-Fi**. La contraseña protege la entrada por la lista; el código directo es una invitación privada. En el servidor local compartido, los teléfonos necesitan una dirección HTTPS de confianza.
3. En la PWA pública, el invitado entra por **System → Unirme con código** y elige **Offline · Solicitud Wi-Fi**. Introduce el código de 24 dígitos y la contraseña si se configuró. Pulsa **Generar solicitud sin Internet** y envía ese texto al anfitrión.
4. El anfitrión pega la solicitud, pulsa **Generar respuesta** y devuelve el texto. El invitado lo pega y pulsa **Conectar sin Internet**. Bluetooth puede compartir los textos; la partida viaja por Wi-Fi.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

## 4. Intercambiar objetos o Zen

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:5467ab8fe0728a5add654fd6a35acce34c8054026709a2844bdf0835d09947d7 -->

1. Dentro de la sala entra a **System → TRADE** y toca el nombre del jugador para abrir el intercambio. **System → Party** es una opción aparte. Para una transferencia individual, selecciona un objeto o escribe una cantidad de Zen y pulsa **Proponer transferencia**.

<!-- /coderabbit-ai-generated:v1 -->
2. El otro jugador pulsa **Aceptar** o **Rechazar**. Si acepta, el juego aparta el objeto o debita el Zen del emisor, y espera a que el destinatario confirme el guardado local.
3. Esperen a ver **Transferencia confirmada** antes de salir. Si se interrumpió después de apartar el bien, **Transferencias pendientes de recibo** lo conserva separado de la mochila: reúnete con ese destinatario con los mismos personajes y dispositivos, pulsa **Reintentar** y completa la entrega. El recibo evita que el mismo envío se acredite dos veces. Un envío pendiente no se devuelve automáticamente porque el destinatario podría haberlo recibido.
4. Juega con un anfitrión de confianza. Esta modalidad es cooperativa entre dispositivos y no ofrece la autoridad ni las garantías de una economía administrada centralmente.

## 5. Respaldar la cuenta y recuperar el progreso

- El juego no escribe el progreso en archivos del repositorio ni lo sube al Worker. Las ganancias confirmadas ya están en el dispositivo y persisten al dejar la sala.
- Para poder recuperar la cuenta en otro teléfono, configura el servidor de respaldo privado siguiendo el [README](README.md): configura un volumen persistente y `MU_BACKUP_DIR`, `MU_BACKUP_ORIGINS` y `MU_RECOVERY_KEY` en el servidor Node; configura `VITE_BACKUP_URL` en GitHub y publica la web. En el juego, abre **Web / APK-WEB**, enlaza el respaldo privado y guarda el código de recuperación fuera del teléfono.
- Cuando regrese Internet, abre el juego con esa cuenta para que reintente el respaldo pendiente. Usa **Web / APK-WEB → Sincronizar** y comprueba que el respaldo se completó antes de cambiar de dispositivo. Los objetos y Zen confirmados forman parte de la partida respaldada.
- También puedes **Exportar respaldo (.json)** y guardar el archivo en privado. El respaldo completo incluye las transferencias aún apartadas en ese dispositivo; el respaldo privado de cuenta se centra en el progreso y los objetos confirmados. Evita restaurar una copia antigua para reemplazar una partida activa o una transferencia pendiente.

## 6. Prueba rápida para quien mantiene el repositorio

Con las dependencias instaladas, ejecuta `bun run dev` y abre `http://localhost:3000` con dos perfiles o dos cuentas de prueba. Si no se configura una URL externa, el servidor de desarrollo ofrece su propio puente para pruebas; no hace falta Cloudflare. Para verificar el Worker en local, ejecuta `npx --yes wrangler@4.61.1 dev --config signaling/wrangler.jsonc --port 8787 --local` y arranca el juego con `VITE_INVITE_SIGNAL_URL=http://localhost:8787 bun run dev`. Verifica creación, unión, combate, chat, transferencia, cierre, y que el destinatario conserve el saldo tras volver a entrar. La publicación con la URL de producción y la conexión entre redes físicas se verifican desde dos teléfonos reales.
