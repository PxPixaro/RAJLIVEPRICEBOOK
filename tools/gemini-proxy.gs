// Google Apps Script. The Gemini key is kept in Script Properties, never in this file.
const ALLOWED = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
function doPost(e) {
  const reply = o => ContentService.createTextOutput(typeof o === 'string' ? o : JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  try {
    if (e.postData.contents.length > 20000) return reply({error: {code: 413}});
    // simple limit so that nobody can use up the free quota: 60 requests a minute
    const cache = CacheService.getScriptCache(), slot = 'n' + Math.floor(Date.now() / 60000);
    const used = Number(cache.get(slot) || 0);
    if (used >= 60) return reply({error: {code: 429}});
    cache.put(slot, String(used + 1), 120);
    const request = JSON.parse(e.postData.contents);
    if (ALLOWED.indexOf(request.model) < 0) return reply({error: {code: 400}});
    const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    const response = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + request.model + ':generateContent', {
      method: 'post', contentType: 'application/json', headers: {'x-goog-api-key': key},
      payload: JSON.stringify(request.body), muteHttpExceptions: true
    });
    return reply(response.getContentText());
  } catch (err) {
    return reply({error: {code: 500}});
  }
}
