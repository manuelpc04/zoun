<p align="center">
  <img src="src-tauri/icons/128x128.png" alt="Logo de Zoun" width="96" height="96" />
</p>

<h1 align="center">Zoun</h1>

<p align="center">
  Menú rápido superpuesto para Windows inspirado en el menú de PS4.<br />
  Controla música, volumen por aplicación y llamadas de Discord con teclado, ratón o mando sin hacer Alt+Tab mientras juegas.
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>Español</strong>
</p>

<p align="center">
  <a href="https://github.com/manuelpc04/zoun/releases"><img src="https://img.shields.io/github/v/release/manuelpc04/zoun?style=flat-square" alt="Última versión" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="Licencia MIT" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%2010%2F11-0078D6?style=flat-square" alt="Windows 10/11" />
</p>

---

<table>
  <tr>
    <td align="center">
      <img src="docs/screenshots/zoun-dark-red.png" alt="Zoun en tema oscuro con acento dinámico rojo sobre Rocket League" />
      <br /><sub>Tema oscuro · Acento dinámico rojo</sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/zoun-dark-cyan.png" alt="Zoun en tema oscuro con acento dinámico cian sobre Rocket League" />
      <br /><sub>Tema oscuro · Acento dinámico cian</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="docs/screenshots/zoun-light-gold.png" alt="Zoun en tema claro con acento dinámico arena y dorado sobre Rocket League" />
      <br /><sub>Tema claro · Acento dinámico dorado</sub>
    </td>
    <td align="center">
      <img src="docs/screenshots/zoun-light-blue.png" alt="Zoun en tema claro con acento dinámico azul cielo y naranja sobre Rocket League" />
      <br /><sub>Tema claro · Acento dinámico azul y naranja</sub>
    </td>
  </tr>
</table>

## ¿Por qué Zoun?

Hice Zoun porque echaba de menos un menú rápido tipo consola en Windows. Cada vez que quería bajarle el volumen a un amigo en Discord, silenciar una app o pasar de canción en Spotify en mitad de una partida, tocaba hacer Alt+Tab o abrir tres ventanas distintas. Zoun junta todo eso en un dock lateral que abres con un atajo o con tu mando (botón PS, Xbox, Home o cualquier botón o combinación).

Funciona como una ventana transparente normal siempre encima (Tauri 2 + Rust + React), sin inyección de DLLs, sin hooks en juegos y sin telemetría, así que no da problemas con sistemas anti-cheat.

## Qué incluye

- **Now Playing (Windows SMTC)**: muestra título, artista, carátula real, barra de progreso, controles de reproducción y volumen del reproductor activo. Puedes elegir entre modo **Detectable** (decide Windows), **Seleccionable** (fijar una app concreta como Spotify) o **Lista de prioridad**.
- **Audio del sistema y por aplicación (WASAPI / Core Audio)**: volumen maestro con botón de silencio, más sliders de volumen, mute e iconos nativos de cada app abierta.
- **Control de Discord en vivo (Local RPC/IPC)**: se conecta directamente a tu Discord de escritorio sin servidores externos ni bots. Muestra el ping de voz (`ms`), indicador al hablar, mutear/ensordecer/colgar, volumen local (0–200 %) y mute por miembro en una sola línea, canales rápidos con vista previa de quién hay dentro (hasta 5 fijados o 3 recientes), cambio rápido de sala estando en llamada y una vista **Todos** integrada en la propia tarjeta **Chat** (con botón **Atrás**) que muestra solo las salas con gente conectada de tus comunidades elegidas.
- **Soporte universal de mandos (XInput + Raw Input HID)**: funciona de forma nativa en segundo plano con mandos **Xbox**, **PlayStation** (DualShock 4, DualSense y DualSense Edge por USB o Bluetooth), **Nintendo Switch Pro** y **mandos HID genéricos**. Abre/cierra Zoun con el botón **PS / Xbox / Home** o graba cualquier botón o combinación de 2–3 botones (pulsación instantánea `0 s` o mantenida hasta `3 s`), con etiquetas adaptadas automáticamente a tu mando. Al abrir preselecciona Play/Pausa, recuerda el foco y funciona también dentro de Ajustes (`B`/`○` o `Esc` para volver), además de 7 atajos rápidos configurables con el menú abierto.
- **Personalización, idioma y perfiles**: temas Sistema (reactivo en vivo a Windows), Oscuro y Claro; selector de idioma **Español / English**; tematización dinámica dual extraída de la carátula actual (acento + fondo del panel con contraste WCAG, más 5 colores sólidos); 3 estilos de iconos; 4 tipografías locales (**Sora**, **Exo 2**, **Michroma + Inter**, **Geist + Geist Mono**) con vista previa; orden de widgets, perfiles e interruptor de **Inicio con Windows** en Ajustes.

## Requisitos

- Windows 10 o Windows 11 (64 bits)
- Microsoft Edge WebView2 Runtime (viene preinstalado en Windows 11 y en la mayoría de Windows 10)

## Instalación

1. Descarga el último instalador (`.exe` / `.msi`) o ejecutable portable desde [GitHub Releases](https://github.com/manuelpc04/zoun/releases).
2. Ejecútalo. Zoun arranca oculto en la bandeja del sistema (sin ocupar sitio en la barra de tareas).
3. Ábrelo con `Ctrl+Shift+Space`, `F8`, haciendo clic en el icono de la bandeja o con el botón **PS / Xbox / Home** de tu mando (o la combinación que prefieras en Ajustes).
4. *(Opcional)* Activa **Inicio con Windows** en Ajustes si quieres que se inicie con tu sesión.

> **Aviso sobre Windows SmartScreen:** Al ser un proyecto open source independiente sin certificado de firma de código de pago, Windows SmartScreen puede mostrar *"Editor desconocido"* la primera vez. Puedes pulsar **Más información → Ejecutar de todas formas**, o revisar el código y [compilarlo tú mismo](#compilar-desde-el-código-fuente).

## Controles y atajos

| Acción | Por defecto | Configurable |
| --- | --- | --- |
| Abrir / cerrar Zoun (teclado) | `Ctrl+Shift+Space` o `F8` | Sí (Ajustes → Atajos globales) |
| Abrir / cerrar Zoun (mando) | Mantener botón **PS / Xbox / Home** (1 s) | Sí (grabar cualquier botón o combinación de 2–3 botones, `0 s` instantáneo a `3 s`, preajustes y vibración en XInput) |
| Navegar por el menú (mando) | Cruceta / Stick izquierdo, `A`/`✕` aceptar, `B`/`○` volver/cerrar | Fijo |
| Atajos rápidos (con menú abierto) | `Y`/`△` Play/Pausa, `LB`/`L1` y `RB`/`R1` Ant/Sig, `X`/`□` Mutear Discord, `LT`/`L2` Ensordecer, `RT`/`R2` Silenciar maestro | Sí (Ajustes → Mando, etiquetas adaptadas al mando) |

> **Consejo para mandos:** Para que Xbox Game Bar o Steam no se solapen con el botón PS / Xbox / Home, desactiva *"Abrir Game Bar con este botón"* en **Configuración de Windows → Juegos → Game Bar** y el foco del botón guía en **Steam → Parámetros → Mando**, o graba una combinación propia (como `L1 + R1` o `Share + Options`) en **Ajustes → Mando**.

## Configuración de Discord

Como Zoun habla directamente con tu cliente de Discord local sin ningún servidor propio, solo tienes que crear una app gratuita en el Discord Developer Portal una vez (son 2 minutos). Las credenciales se guardan cifradas en tu PC con Windows DPAPI.

Tienes la guía paso a paso en [docs/DISCORD_SETUP.es.md](docs/DISCORD_SETUP.es.md) (y también una guía integrada con botones para abrir el portal y copiar `http://localhost` dentro de **Ajustes → Discord**).

## Limitaciones conocidas

- No se superpone sobre juegos en **pantalla completa exclusiva** (usa modo ventana sin bordes).
- No bloquea la entrada del mando para que deje de llegar al juego en segundo plano.
- La importación/exportación de ajustes aún no está implementada.

## Compilar desde el código fuente

Necesitas **Node.js 20+**, **Rust (estable)** y **MSVC Build Tools / Windows SDK**.

```powershell
git clone https://github.com/manuelpc04/zoun.git
cd zoun
npm install
npm run tauri dev
```

Para comprobar tests o generar el instalador de release:

```powershell
npm run typecheck
npm run test
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri build
```

## Contribuir y seguridad

- Cualquier PR o reporte de bug es bienvenido. Consulta [CONTRIBUTING.md](CONTRIBUTING.md) antes de enviar cambios.
- Si encuentras un fallo de seguridad, revisa [SECURITY.md](SECURITY.md) para reportarlo en privado.

## Licencia

[MIT](LICENSE) © 2026 Manuel Pérez.
