# Nueva Lima City — versión de escritorio

## Ejecutar en Windows
1. Descarga el archivo instalador `.exe` o el ejecutable portable desde la sección **Actions** de GitHub, en el artefacto `Nueva-Lima-City-Windows`.
2. Para la versión instalable, ejecuta el instalador y abre **Nueva Lima City** desde el escritorio.
3. La versión portable se puede abrir directamente.

## Desarrollo local
Requiere Node.js 22 o superior.

```bash
npm install
npm run dev
```

## Generar ejecutables de Windows
En Windows:

```bash
npm install
npm run package:win
```

Los archivos se generan en `release/` (instalador NSIS y versión portable x64).

El ejecutable empaqueta la aplicación web actual mediante Electron; no convierte el proyecto en un juego Three.js 5 nativo.
