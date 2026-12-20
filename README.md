# Estudio de radio y televisión

Aplicación para Android, independiente, para escuchar radios de internet y ver o escuchar canales de televisión de muchos países.
Pensada para todas las personas: tiene botones grandes con texto, cinco temas de colores, letra ajustable, avisos escritos y leídos por lectores de pantalla, vibración opcional y un modo simple.

Con el sello del Poeta. Comunidad de WhatsApp: https://chat.whatsapp.com/K7jF65B2XQjDAemtvxmaxk

## Qué hace

- Radios por país y búsqueda de radios por nombre en todo el mundo (directorio abierto Radio Browser).
- Televisión por país, en español de todo el mundo, deportes y fútbol, y por categorías (directorio público iptv-org).
- Si un canal no se puede reproducir, lo reintenta las veces que elijas (de 1 a 5, por defecto 3) y después pasa solo al siguiente canal.
- Si no hay internet, lo dice, espera y vuelve a sintonizar solo cuando regrese. Un indicador arriba muestra siempre si hay conexión.
- Sigue sonando con la pantalla apagada o en otra app.
- Favoritas con acceso rápido en el inicio, recientes, pantalla grande de "Ahora suena", temporizador para dormir con el volumen bajando poco a poco.
- Probar cuáles canales de una lista funcionan, mi lista M3U, compartir canal y compartir favoritas por WhatsApp.
- Grabar la radio en Descargas, qué canción suena.
- Locutor con voz opcional, vibración opcional, pantalla encendida mientras ves televisión.

## Cómo conseguir el APK, paso a paso

No necesitas Android Studio. GitHub compila la aplicación por ti.

### 1. Crear la cuenta y el repositorio

1. Entra a https://github.com y crea una cuenta, o inicia sesión.
2. Pulsa el botón **New** o **Nuevo repositorio**, o entra a https://github.com/new.
3. En **Repository name** escribe `estudio-radio-tv`.
4. Elige **Public** o **Private**. Los dos funcionan.
5. **No marques** Add a README, ni .gitignore, ni license. Ya vienen incluidos.
6. Pulsa **Create repository**.

### 2. Subir los archivos

**Opción A, desde una computadora, la más fácil**

1. Descomprime `estudio-radio-tv.zip`.
2. En la página del repositorio nuevo pulsa **uploading an existing file**.
3. Arrastra **todo el contenido** de la carpeta descomprimida, incluida la carpeta oculta `.github`. Si tu sistema no muestra las carpetas ocultas, actívalas en el explorador de archivos.
4. Abajo pulsa **Commit changes**.

**Opción B, con la terminal (computadora, o Termux en el teléfono)**

1. Instala git. En Termux: `pkg install git`.
2. Entra a la carpeta descomprimida y escribe, cambiando TU_USUARIO por tu nombre de usuario de GitHub:

       sh subir.sh TU_USUARIO

3. Cuando pida contraseña, usa un **token**, no tu contraseña. Para crearlo: GitHub, Settings, Developer settings, Personal access tokens, Tokens (classic), Generate new token. Marca los permisos `repo` y `workflow`.

**Desde el teléfono con el navegador no se pueden subir carpetas.** Usa Termux o una computadora.

### 3. Esperar la compilación

1. Entra a la pestaña **Actions** del repositorio.
2. Verás una ejecución llamada **Compilar APK**. Tarda de 4 a 8 minutos. Un círculo amarillo es que sigue trabajando, una palomita verde es que terminó bien, una cruz roja es que falló.
3. Si la compilación no arranca sola, entra a **Compilar APK** y pulsa **Run workflow**.

### 4. Descargar e instalar

1. Cuando termine, entra a la ejecución y baja hasta **Artifacts**.
2. Descarga **Estudio-Radio-TV-APK**. Es un archivo ZIP. Descomprímelo y dentro está `Estudio-Radio-TV.apk`.
3. Ábrelo en el teléfono. Si Android lo pide, permite **instalar apps de esta fuente**.
4. Si aparece un aviso de Play Protect, es porque la app no viene de la tienda. Elige instalar de todos modos.

### 5. Publicar una versión con enlace de descarga fijo

Para que el APK quede en la sección **Releases**, con un enlace que puedas compartir:

    git tag v1.1
    git push origin v1.1

La compilación se repite y el APK queda adjunto en **Releases**.

## Si falla la compilación

1. Entra a Actions, abre la ejecución con la cruz roja y luego el paso que falló.
2. Copia las últimas líneas del error.
3. Pásalas para corregirlas.

El proyecto no se pudo compilar en el entorno donde se escribió. Lo que sí se probó es la lógica de reintentos, sin conexión, listas y pantallas, con `node tests/core.test.js` y `node tests/smoke.test.js`. Esas pruebas también se ejecutan en cada compilación.

## Estructura

- `app/src/main/assets/web/` la aplicación: `index.html`, `style.css`, `core.js` y `app.js`.
- `app/src/main/java/com/poeta/estudio/` la parte de Android: `MainActivity.java` y `KeepAliveService.java`.
- `tests/` pruebas de la lógica.
- `.github/workflows/compilar.yml` la receta que compila el APK.

## Notas

- El APK es de depuración, firmado con la clave de depuración de Android. Sirve para instalar y compartir. Para publicarlo en Google Play habría que firmarlo con tu propia clave.
- Las listas de canales vienen de directorios públicos que mantiene la comunidad. Algunos canales cambian, caen o están bloqueados por país. No son de esta aplicación.
- Respeta los derechos de autor. Las grabaciones son para uso personal.
- Android 10 o superior.
