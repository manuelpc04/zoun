mod audio;
mod autostart;
mod discord;
mod discord_auth;
mod gamepad;
mod media;
mod shortcuts;
mod tray;
mod window;

use std::sync::Arc;

use crate::window::MenuState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            let _ = window::show_menu(app);
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            app.manage(MenuState::new());
            tray::create(app.handle())?;
            shortcuts::register(app.handle())?;

            // Hilo de fondo: botón Xbox mantenido alterna el menú y, con el menú
            // abierto, envía la navegación del mando al frontend.
            let gamepad_config = Arc::new(gamepad::GamepadConfig::new());
            app.manage(Arc::clone(&gamepad_config));
            gamepad::start_watcher(app.handle().clone(), gamepad_config);

            // Hilo de fondo persistente para Discord Local RPC/IPC.
            discord::start_worker(app.handle().clone());

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            window::show_menu_command,
            window::hide_menu_command,
            window::request_hide_command,
            window::toggle_menu_command,
            media::get_media_track_command,
            media::media_toggle_play_command,
            media::media_next_command,
            media::media_previous_command,
            media::get_media_source_pid_command,
            media::list_media_sessions_command,
            media::set_media_source_config_command,
            audio::get_master_volume_command,
            audio::set_master_volume_command,
            audio::get_master_mute_command,
            audio::set_master_mute_command,
            audio::get_audio_sessions_command,
            audio::get_app_volume_command,
            audio::set_app_volume_command,
            audio::set_app_mute_command,
            gamepad::set_gamepad_config_command,
            gamepad::get_gamepad_status_command,
            gamepad::set_gamepad_capture_mode_command,
            discord::get_discord_state_command,
            discord::get_discord_auth_info_command,
            discord::save_discord_credentials_command,
            discord::authorize_discord_command,
            discord::disconnect_discord_command,
            discord::set_discord_mute_command,
            discord::set_discord_deafen_command,
            discord::leave_discord_voice_command,
            discord::join_discord_voice_command,
            discord::get_discord_channel_previews_command,
            discord::get_discord_active_channels_command,
            discord::set_discord_member_volume_command,
            discord::set_discord_member_mute_command,
            discord::list_discord_guilds_command,
            discord::list_discord_guild_voice_channels_command,
            discord::open_discord_developer_portal_command,
            autostart::get_autostart_command,
            autostart::set_autostart_command,
            shortcuts::set_global_shortcuts_command,
            tray::set_tray_language_command
        ])
        .on_window_event(|window, event| match event {
            tauri::WindowEvent::CloseRequested { api, .. } => {
                // La X del SO no existe (decorations: false), pero si el sistema
                // genera el evento igualmente, solo prevenimos el cierre.
                // El ocultado real lo gestiona hide_menu() desde el frontend.
                api.prevent_close();
            }
            tauri::WindowEvent::Focused(false) => {
                window::handle_focus_lost(window.app_handle());
            }
            _ => {}
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
