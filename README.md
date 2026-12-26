# Estudio de radio y televisión

Aplicación para Android, independiente, para escuchar radios de internet y ver o escuchar canales de televisión de muchos países.
Pensada para todas las personas: botones grandes con texto, cinco temas de colores, letra ajustable, avisos escritos y leídos por lectores de pantalla, vibración opcional y un modo simple.

Con el sello del Poeta. Comunidad de WhatsApp: https://chat.whatsapp.com/K7jF65B2XQjDAemtvxmaxk

## Qué trae la versión 1.3

- Radios por país, con hasta 500 emisoras por país, y búsqueda de radios por nombre en todo el mundo.
- Televisión por país, en español, deportes y por categorías.
- Barra de búsqueda de países: más de 240 países, con radios y televisión de cada uno.
- Ecualizador con 7 estilos listos, ajuste por bandas, refuerzo de graves y de volumen.
- Películas: canales de películas las 24 horas y películas completas del Archivo de Internet, con reanudar donde te quedaste.
- Podcasts: busca y escucha, con velocidad y saltos de 15 segundos.
- Lista de la comunidad: el archivo `comunidad.m3u` de este repositorio. Quien administra agrega radios y canales y todos los reciben con el botón Actualizar, sin reinstalar la app.
- Si un canal falla, lo reintenta y prueba otra señal del mismo canal antes de pasar al siguiente. Si no hay internet, lo dice, espera y vuelve solo.
- Botón para actualizar las listas y botón para buscar una versión nueva de la app, que la descarga e instala.
- Fútbol de hoy: los partidos del día con su hora, leídos en voz alta si quieres, y una guía de dónde verlos: canales de deportes gratis, Pluto TV, Zapping, LigaFUTVE y Disney+. La app no retransmite partidos de servicios de pago.
- Mis emisoras: agrega una radio o canal con su enlace y envíalo al grupo de WhatsApp.
- Buscar por voz: di "pon Radio Caracas" y la app la busca y la pone.
- Recorrido guiado con voz, para aprender la app en dos minutos.
- Mi resumen de escucha: minutos de hoy y de la semana, tu racha y lo que más oyes, para compartir.
- Invitar a un amigo por WhatsApp.
- Favoritas con acceso rápido, recientes, temporizador para dormir, grabar la radio, compartir, Pluto TV oficial.

## Cómo conseguir el APK

No necesitas Android Studio. GitHub compila la aplicación por ti.

### Con el ZIP, desde el teléfono

1. En tu repositorio, sube `estudio-radio-tv.zip` sin descomprimirlo. Si ya había uno con ese nombre, se reemplaza.
2. Abre `.github/workflows/compilar.yml`, toca el lápiz y pega el texto del archivo `compilar.yml` que viene aparte. Guarda con **Commit changes**.
3. Entra a la pestaña **Actions**, abre **Compilar APK desde el ZIP** y toca **Run workflow**.
4. Espera de 4 a 8 minutos. Palomita verde: terminó bien.
5. Baja a **Artifacts** y descarga el APK, o entra a **Releases** y descárgalo ahí.

### Con las carpetas sueltas

Sube todo el contenido de la carpeta, incluida `.github`, y en **Actions** ejecuta **Compilar APK**.

## Actualizaciones dentro de la app

Cada vez que GitHub compila, publica una versión en **Releases** con el número que está en `app/build.gradle`, en `versionName`. Para sacar una versión nueva:

1. Sube un ZIP o archivos nuevos con un número de versión más alto en `versionName`, por ejemplo 1.4, y en `versionCode`.
2. Cambia también `VERSION` al inicio de `app/src/main/assets/web/app.js`.
3. Compila. En la app, Ajustes, **Buscar una versión nueva de la app** la descarga e instala.

La app se firma con la llave fija `app/estudio.keystore`, así que cada versión se instala encima de la anterior sin borrar nada. Esa llave es pública en el repositorio. Sirve para este proyecto comunitario, pero no para publicar en Google Play.

**Importante:** si ya tenías instalada una versión anterior, firmada con otra llave, desinstálala una sola vez antes de instalar esta.

## Si falla la compilación

Abre la ejecución con la cruz roja en Actions, entra al paso que falló y copia las últimas líneas del error.

## Estructura

- `app/src/main/assets/web/` la aplicación: `index.html`, `style.css`, `core.js`, `extras.js` y `app.js`.
- `app/src/main/java/com/poeta/estudio/` la parte de Android: `MainActivity.java` y `KeepAliveService.java`.
- `comunidad.m3u` la lista de la comunidad.
- `tests/` pruebas de la lógica, que se ejecutan en cada compilación.
- `.github/workflows/compilar.yml` la receta que compila el APK.

## Notas

- Las listas de canales vienen de directorios públicos que mantiene la comunidad: iptv-org, Free-TV, Radio Browser y el Archivo de Internet. Algunos canales cambian, caen o están bloqueados por país. No son de esta aplicación.
- Respeta los derechos de autor. Las grabaciones son para uso personal.
- Android 10 o superior.
