package com.bibley.feature.account

import kotlinx.serialization.json.JsonPrimitive

/**
 * Scripts the native account screens run in the web app (Navigator.runWeb runs them after native writes reach
 * localStorage; openWeb runs them and shows the page). The web's own sync engine (bibley-sync.js) stays the one that
 * syncs: native signs in, then hands the session to it, so there is never a second engine merging the same data.
 */
object AccountWeb {

    /** Once per page: report BibleySync's state into AccountStore.SYNC_STATUS_KEY so the native screen can show it. */
    private const val HOOK = "var B=window.BibleySync;if(!B)return false;if(!window.__bibleyNativeSyncHook){window.__bibleyNativeSyncHook=1;" +
        "var w=function(s){try{localStorage.setItem('${AccountStore.SYNC_STATUS_KEY}',JSON.stringify({state:s.state,error:s.error||'',signedIn:!!s.signedIn,t:Date.now()}))}catch(e){}};" +
        "B.on(w);w(B.status())}"

    /** The page reads the account native just saved and starts its first sync (bibley-sync.js adopt: merges, never wipes). */
    const val ADOPT = "(function(){try{$HOOK;var a=JSON.parse(localStorage.getItem('bibley_account_v1')||'null');" +
        "if(a&&a.token&&a.user&&B.adopt){B.adopt({token:a.token,user:a.user,srv:a.srv||'cf'});return true}}catch(e){}return false})()"

    /** Sync Now. */
    const val SYNC = "(function(){try{$HOOK;B.sync().catch(function(){});return true}catch(e){}return false})()"

    /** Acknowledge this particular sync attempt, including failure. An old status can't complete a new sign-out. */
    internal fun syncBeforeSignOut(request: String): String {
        val id = kotlinx.serialization.json.JsonPrimitive(request).text()
        return "(function(){var B=window.BibleySync,done=function(){try{localStorage.setItem('${AccountStore.FINAL_SYNC_KEY}',$id)}catch(e){}};" +
            "if(!B){done();return false}try{Promise.resolve(B.sync({reason:'signout'})).then(done,done)}catch(e){done()}return true})()"
    }

    /** Just start reporting (opening the screen). */
    const val WATCH = "(function(){try{$HOOK;return true}catch(e){}return false})()"

    /** After a native sign-out: the page notices the record is gone (alive()) and shows itself signed out. */
    const val NOTICE_SIGNOUT = "(function(){try{$HOOK;B.sync().catch(function(){});return true}catch(e){}return false})()"

    fun setAuto(on: Boolean) = "(function(){try{$HOOK;B.setAuto($on);return true}catch(e){}return false})()"

    /** After a native restore: merge both sides again (bibley-move.js restoreText), so older backup items reach this device. */
    const val AFTER_RESTORE = "(function(){try{$HOOK;if(B._test)B._test.meta().user=null;B.sync({reload:true}).catch(function(){});return true}catch(e){}return false})()"

    /**
     * Sign in the way the web does (bibley-sync.js login: new server, then the old one, moving the account). The page says
     * it started, then how it ended, in [AccountStore.LOGIN_STATUS_KEY].
     */
    fun login(username: String, password: String): String = "(function(){var say=function(s,e){try{localStorage.setItem('${AccountStore.LOGIN_STATUS_KEY}'," +
        "JSON.stringify({state:s,error:e||'',t:Date.now()}))}catch(x){}};try{var B=window.BibleySync;if(!B||!B.login)return false;say('started');" +
        "B.login(${JsonPrimitive(username)},${JsonPrimitive(password)}).then(function(){say(B.isSignedIn()?'ok':'error',B.status().error)})" +
        ".catch(function(e){say('error',e&&e.message)});try{$HOOK}catch(x){}return true}catch(e){say('error',e&&e.message)}return false})()"

    // Fallbacks: what is still the web's (opened and shown).
    const val OPEN_WEB_ACCOUNT = "(function(){var S=window.BibleySettings;if(!S)return false;S.open('account');return true})()"
    const val MOVE = "(function(){var M=window.BibleyMove;if(M&&M.open){M.open();return true}var S=window.BibleySettings;if(S)S.open('account');return false})()"
    /** The web makes a backup from this device's storage when no server answers (bibley-move.js buildBackup). */
    const val DEVICE_BACKUP = "(function(){var M=window.BibleyMove;if(M&&M.downloadBackup){M.downloadBackup();return true}var S=window.BibleySettings;if(S)S.open('account');return false})()"
    const val UNLIMITED = "(function(){var C=window.BibleyCloudAI;if(C&&C.openUnlimited){C.openUnlimited();return true}var S=window.BibleySettings;if(S)S.open('account','acctai');return false})()"
    const val ADMIN = "(function(){var C=window.BibleyCloudAI;if(C&&C.openAdmin){C.openAdmin();return true}var S=window.BibleySettings;if(S)S.open('account');return false})()"
    fun friends(tab: String) = "(function(){var F=window.BibleyFriends;if(F&&F.open){F.open({tab:'$tab'});return true}return false})()"

}
