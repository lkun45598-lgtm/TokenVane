use security_framework::{item::{ItemClass,ItemSearchOptions},passwords};

const ITEM_NOT_FOUND:i32=-25300; // errSecItemNotFound

fn failure()->String{"无法访问 macOS 钥匙串，请解锁登录钥匙串并允许 TokenVane 访问".into()}

pub(crate) fn read(service:&str,account:&str)->Result<Option<Vec<u8>>,String>{
    match passwords::get_generic_password(service,account){
        Ok(bytes)=>Ok(Some(bytes)),Err(error) if error.code()==ITEM_NOT_FOUND=>Ok(None),Err(_)=>Err(failure()),
    }
}

pub(crate) fn exists(service:&str,account:&str)->Result<bool,String>{
    // Discover the item without requesting its secret or prompting at startup.
    match ItemSearchOptions::new().class(ItemClass::generic_password()).service(service).account(account).load_attributes(true).load_data(false).limit(1i64).search(){
        Ok(items)=>Ok(!items.is_empty()),Err(error) if error.code()==ITEM_NOT_FOUND=>Ok(false),Err(_)=>Err(failure()),
    }
}

pub(crate) fn save(service:&str,account:&str,secret:&[u8])->Result<(),String>{
    passwords::set_generic_password(service,account,secret).map_err(|_|failure())
}

pub(crate) fn delete(service:&str,account:&str)->Result<(),String>{
    match passwords::delete_generic_password(service,account){Ok(())=>Ok(()),Err(error) if error.code()==ITEM_NOT_FOUND=>Ok(()),Err(_)=>Err(failure())}
}

#[cfg(test)]
mod tests{
    use super::*;
    #[test]
    fn macos_keychain_roundtrip_and_account_isolation(){
        let service=format!("com.ccusage.codex.desktop.test.{}",uuid::Uuid::new_v4());
        struct Cleanup(String);
        impl Drop for Cleanup{fn drop(&mut self){let _=delete(&self.0,"fixture");}}
        let _cleanup=Cleanup(service.clone());
        assert!(!exists(&service,"fixture").unwrap());
        save(&service,"fixture",b"synthetic-test-secret").unwrap();
        assert!(exists(&service,"fixture").unwrap());
        assert_eq!(read(&service,"fixture").unwrap().as_deref(),Some(b"synthetic-test-secret".as_slice()));
        assert_eq!(read(&service,"another-account").unwrap(),None);
        save(&service,"fixture",b"replaced-test-secret").unwrap();
        assert_eq!(read(&service,"fixture").unwrap().as_deref(),Some(b"replaced-test-secret".as_slice()));
        delete(&service,"fixture").unwrap();delete(&service,"fixture").unwrap();
        assert_eq!(read(&service,"fixture").unwrap(),None);
    }
}
