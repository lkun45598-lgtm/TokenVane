//! The standalone library is isolated from the installed database. Both use the
//! same desktop process, native file protections and platform APIs.
use crate::{sync_utils,tokenvane};
#[cfg(test)]
use crate::test_support;
pub(crate) mod clients;
pub(crate) mod cloud;
pub(crate) mod config;
pub(crate) mod resources;
pub(crate) mod sessions;
pub(crate) mod utilities;
pub(crate) mod legacy;
pub(crate) mod proxy;
pub(crate) mod state;
#[cfg(test)]
pub(crate) mod desktop_tests;

pub fn recover() -> Result<(),String>{
    if !config::get_app_config_dir().is_dir(){return Ok(())}
    state::recover()?;
    proxy::recover()
}

pub fn close(){
    if proxy::running(){
        if let Err(e)=proxy::studio_stop_proxy_with_restore(){
            log::warn!("Studio 配置恢复失败 {e}");
        }
    }
}
