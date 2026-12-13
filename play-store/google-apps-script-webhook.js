/**
 * Google Apps Script Receiver for FrostFlip by MTS — VIP Email & WhatsApp Leads
 *
 * SETUP (2 minutes, 100% Free):
 * 1. Create a new Google Sheet (e.g. "FrostFlip VIP Leads").
 * 2. Open Extensions -> Apps Script, delete any starter code, and paste this file.
 * 3. Click Deploy -> New deployment -> Select type: "Web app".
 *    - Description: FrostFlip Lead Collector
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Click Deploy, authorize permissions, and copy the "Web app URL" (https://script.google.com/macros/s/.../exec).
 * 5. Add that URL as GitHub repository secret `VITE_LEAD_WEBHOOK_URL` (or paste into `.env`).
 */

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Leads') || ss.insertSheet('Leads');

    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        'Received At',
        'Email',
        'WhatsApp / Phone',
        'Marketing Consent',
        'Consent Timestamp',
        'Referral Code',
        'App',
        'Platform',
      ]);
      sheet.getRange(1, 1, 1, 8).setFontWeight('bold');
    }

    sheet.appendRow([
      new Date().toISOString(),
      String(data.email || ''),
      String(data.phone || ''),
      data.consented ? 'YES' : 'NO',
      String(data.consentAt || ''),
      String(data.referralCode || ''),
      String(data.app || 'FrostFlip by MTS'),
      String(data.platform || ''),
    ]);

    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(
      ContentService.MimeType.JSON,
    );
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) }),
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
