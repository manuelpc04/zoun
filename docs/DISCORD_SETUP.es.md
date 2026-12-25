# Guía de configuración de Discord (Local RPC)

[English](DISCORD_SETUP.md) · **Español**

Zoun controla las llamadas de voz de Discord directamente a través de tu cliente de escritorio mediante **Local RPC/IPC** (`\\.\pipe\discord-ipc-0`). Al no depender de ningún servidor externo, cada usuario crea una sola vez su propia aplicación gratuita en Discord. Tus credenciales nunca salen de tu equipo y se guardan cifradas con **Windows DPAPI**.

---

## Paso 1: Crear una aplicación en Discord

1. Entra en el [Discord Developer Portal](https://discord.com/developers/applications) e inicia sesión.
2. Pulsa **New Application** (arriba a la derecha), ponle de nombre `Zoun` (o el que prefieras), acepta las condiciones y pulsa **Create**.

## Paso 2: Configurar la redirección OAuth2

1. En el menú lateral izquierdo, entra en **OAuth2**.
2. En el apartado **Redirects**, pulsa **Add Redirect** y escribe exactamente:
   ```text
   http://localhost
   ```
3. Pulsa **Save Changes** abajo para guardar.

## Paso 3: Copiar Client ID y Client Secret

1. En esa misma página (**OAuth2 → Client information**):
   - Copia el **Client ID**.
   - Pulsa **Reset Secret** (si no se muestra) y copia el **Client Secret**.

> Mantén tu Client Secret en privado: no lo compartas ni lo subas a ningún repositorio.

## Paso 4: Vincular Zoun con Discord

1. Asegúrate de tener abierto **Discord de escritorio**.
2. Abre **Zoun → Ajustes → Discord**.
3. Pega tu **Client ID** y tu **Client Secret**, y pulsa **Guardar**.
4. Pulsa **Conectar con Discord**.
5. Aparecerá una ventana de autorización dentro de tu cliente de Discord: pulsa **Autorizar**.

¡Listo! Cada vez que entres en un canal de voz verás automáticamente el ping de voz en vivo (`ms`), los participantes, quién está hablando, y podrás mutearte, ensordecerte, colgar o ajustar el volumen local (0–200 %) y silencio de cada persona.

## Paso 5 (opcional): Comunidades vigiladas y canales rápidos

1. En **Ajustes → Discord**, pulsa **Seleccionar comunidades** y marca hasta **8 servidores** que quieras vigilar.
2. Despliega cualquier servidor para **fijar hasta 5 canales de voz favoritos** (si no fijas ninguno, Zoun recuerda automáticamente tus 3 últimos canales usados).
3. En el menú principal, pulsa **Todos** en la tarjeta **Chat** para cambiar la tarjeta a la vista de salas activas con gente conectada de tus servidores (con botón **Atrás** para volver), o usa **Cambiar** estando en llamada para saltar directamente a otra sala.

---

## Seguridad y almacenamiento

- Las credenciales y tokens OAuth2 se cifran con **Windows DPAPI** (`CryptProtectData`, vinculado a tu usuario de Windows) y se guardan en `%LOCALAPPDATA%\Zoun\discord.dat`.
- Zoun solo se comunica con tu cliente local de Discord y con `https://discord.com/api/oauth2/token` para obtener o renovar el token OAuth2.
- Puedes desconectar y borrar los tokens en cualquier momento desde **Ajustes → Discord → Desconectar**.

## Solución de problemas

- **"Discord cerrado"**: asegúrate de usar la aplicación de escritorio de Discord (la versión web en el navegador no expone Local RPC).
- **Error OAuth2 / redirect inválido**: comprueba que `http://localhost` (sin barra final y con `http`, no `https`) esté guardado en **OAuth2 → Redirects**.
- **No aparece la ventana de autorización**: comprueba si Discord está minimizado en la bandeja y tráelo al frente al pulsar **Conectar con Discord**.
