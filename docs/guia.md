# Guía del perfil

Este repositorio contiene el README que aparece en [github.com/esneidermoo19](https://github.com/esneidermoo19). Aquí se explica cómo está hecho y cómo cambiarlo.

## Qué hay en cada lugar

| Ruta | Contenido |
| --- | --- |
| `README.md` y `README.en.md` | El perfil en español y en inglés. Los textos se editan a mano. |
| `img/` | Las imágenes SVG. Las generan los scripts, así que no se editan a mano. |
| `scripts/imagenes.mjs` | Genera la portada, los botones, los proyectos y las tecnologías. |
| `scripts/actividad.mjs` | Genera el panel de actividad con datos de GitHub. |
| `scripts/actividad.test.mjs` | Prueba los cálculos y los textos del panel. |
| `scripts/lib/` | Colores, fuentes, iconos y piezas SVG compartidas. |
| `.github/workflows/actividad.yml` | Actualiza el panel cada día. |

Cada imagen existe en claro y oscuro, y en español e inglés. La portada, los proyectos, las tecnologías y el panel también tienen una versión para celular, con `movil` en el nombre.

## Hacer un cambio

Se necesita Node.js 22, sin instalar dependencias.

| Para cambiar | Se edita |
| --- | --- |
| Los textos del perfil | `README.md` y `README.en.md` |
| La portada | `HERO` en `scripts/imagenes.mjs` |
| La foto de la portada | `AVATAR` en `scripts/imagenes.mjs`. Es una copia dibujada de la foto de GitHub y no se actualiza sola. |
| Las tarjetas de proyectos | `PROJECTS` en `scripts/imagenes.mjs` |
| Las tecnologías | `STACK` en `scripts/imagenes.mjs`. Un logotipo nuevo se agrega en `scripts/lib/icons.mjs`. |
| Los colores | `THEMES` en `scripts/lib/tokens.mjs` |
| Los textos del panel | `COPY` en `scripts/actividad.mjs` |

Después de editar un script:

```bash
node scripts/imagenes.mjs
node --test scripts/*.test.mjs
```

El primer comando vuelve a crear las imágenes fijas y el segundo ejecuta las pruebas. Las imágenes nuevas van en el mismo commit que el cambio, porque el workflow falla si no coinciden con el script.

## Panel de actividad

Los datos salen de la API de GitHub y cubren el último año.

| Dato | Cómo se calcula |
| --- | --- |
| Contribuciones | El total del calendario de GitHub, con las privadas incluidas. |
| Días activos | Días con al menos una contribución entre los últimos 30. |
| Mejoras integradas | Pull requests públicos fusionados, sin límite de fecha. |
| Contribuciones mensuales | La suma de los días de cada uno de los últimos 12 meses. |
| Actividad por tipo | Commits, pull requests, revisiones e issues públicos. El porcentaje es sobre la suma de los cuatro. |

- En los cuadros por mes, el azul más fuerte es solo para el mes más activo. La barra compara cada mes con ese.
- Las contribuciones privadas se muestran solo como cantidad, porque GitHub no indica su tipo. Para que se cuenten, el perfil debe tener activada la opción "Private contributions".
- Un dato que GitHub no entregue aparece como "Sin datos", no como cero.

## Actualización automática

El workflow corre todos los días a las 7 p. m. de Colombia (00:00 UTC), aunque GitHub puede retrasarlo unos minutos. También corre con cada cambio en `main` y se puede iniciar a mano desde la pestaña [Actions](https://github.com/esneidermoo19/esneidermoo19/actions/workflows/actividad.yml).

1. Ejecuta las pruebas.
2. Comprueba que las imágenes fijas estén al día.
3. Pide los datos a GitHub, con hasta cuatro intentos.
4. Guarda el panel en `img/actividad/` con un commit en `main`.

Si un paso falla, no se guarda nada y queda el último panel correcto. En un pull request hace los tres primeros pasos y adjunta el panel para revisarlo, sin guardarlo.

Usa el `GITHUB_TOKEN` que GitHub crea para cada ejecución, así que no hay claves que configurar. El registro muestra solo totales, sin nombres de repositorios privados.

Para que un cambio no inicie el workflow, por ejemplo uno de documentación, se escribe `[skip ci]` en el mensaje del commit. Al fusionar un pull request, el mensaje de la fusión también debe llevarlo.

## Créditos

Los logotipos de tecnologías son de [Simple Icons](https://simpleicons.org), con licencia CC0 1.0. Los demás iconos son propios de este repositorio.
