#!/bin/sh
# Uso: sh subir.sh TU_USUARIO_DE_GITHUB
# Antes crea en GitHub un repositorio vacío llamado estudio-radio-tv.
if [ -z "$1" ]; then
  echo "Escribe tu usuario de GitHub. Ejemplo: sh subir.sh miusuario"
  exit 1
fi
git init
git add -A
git commit -m "Primera versión del Estudio de radio y televisión"
git branch -M main
git remote add origin "https://github.com/$1/estudio-radio-tv.git"
git push -u origin main
echo "Listo. Entra a la pestaña Actions de tu repositorio para ver cómo se compila."
