const HOST = "^https?://login\\.microsoftonline\\.com/";
const TYPES = ["main_frame", "sub_frame"];

function getState(callback) {
   chrome.storage.local.get('state', function(data) {
      callback(data.state === undefined ? true : data.state);
   });
}

function setState(state) {
   chrome.storage.local.set({ state: state });
}

function getEmail(callback) {
   chrome.identity.getProfileUserInfo(function(userInfo) {
      callback(userInfo.email);
   });
}

// Rules are rebuilt from current state; "allow" rules (higher priority) skip
// requests that already carry the parameter, mirroring the old webRequest checks.
function buildRules(email) {
   const domain = email.split('@').pop();
   return [
      {
         id: 1, priority: 1,
         action: { type: "redirect", redirect: { transform: { queryTransform: {
            removeParams: ["login_hint"],
            addOrReplaceParams: [{ key: "login_hint", value: email }] } } } },
         condition: { regexFilter: HOST + ".*/authorize", resourceTypes: TYPES }
      },
      {
         id: 2, priority: 2,
         action: { type: "allow" },
         condition: { regexFilter: HOST + ".*/authorize.*[?&](login_hint|sid)=", resourceTypes: TYPES }
      },
      {
         id: 3, priority: 1,
         action: { type: "redirect", redirect: { transform: { queryTransform: {
            removeParams: ["whr"],
            addOrReplaceParams: [{ key: "whr", value: domain }] } } } },
         condition: { regexFilter: HOST + ".*/(saml2|wsfed)", resourceTypes: TYPES }
      },
      {
         id: 4, priority: 2,
         action: { type: "allow" },
         condition: { regexFilter: HOST + ".*/(saml2|wsfed).*[?&]whr=", resourceTypes: TYPES }
      }
   ];
}

function applyRules(state) {
   const removeRuleIds = [1, 2, 3, 4];
   if (!state) {
      chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: removeRuleIds });
      return;
   }
   getEmail(function(email) {
      if (!email) {
         chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: removeRuleIds });
         return;
      }
      chrome.declarativeNetRequest.updateDynamicRules({
         removeRuleIds: removeRuleIds,
         addRules: buildRules(email)
      });
   });
}

function updateIcon(state) {
   chrome.action.setBadgeBackgroundColor({ color: [255, 0, 0, 255] });
   chrome.action.setBadgeText({ text: state ? '' : 'Off' });
}

function refresh() {
   getState(function(state) {
      updateIcon(state);
      applyRules(state);
   });
}

chrome.runtime.onInstalled.addListener(refresh);
chrome.runtime.onStartup.addListener(refresh);
chrome.identity.onSignInChanged.addListener(refresh);

chrome.action.onClicked.addListener(function() {
   getState(function(state) {
      const newState = !state;
      setState(newState);
      updateIcon(newState);
      applyRules(newState);
   });
});
