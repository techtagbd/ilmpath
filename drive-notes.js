// IlmPath note PDFs on Google Drive (folder "IlmPath Notes", anyone-with-link reader).
// Links returned by Drive itself, 2026-12-15. Empty string = no Drive copy yet.
window.ILMPATH_DRIVE_FOLDER = "https://drive.google.com/drive/folders/1GfEchjhJS2112SYkrSdwWRSZT6vAk3H1";
window.ILMPATH_DRIVE_NOTES = {
  quran: "https://drive.google.com/file/d/1eUDD1LBnyAzYuyw1fIqknqIZpZehuEKh/view?usp=drivesdk",
  hadith: "https://drive.google.com/file/d/17vmunlIhqAQq8xylOvE-YLY3gj122PM_/view?usp=drivesdk",
  arabic1: "https://drive.google.com/file/d/1nyC9kuW6kmnS6b_b8SoxEeJMKkhC_Ps8/view?usp=drivesdk",
  arabic2: "https://drive.google.com/file/d/1SHvgUm28pd2QB5f7la-F91xY0LOwIigA/view?usp=drivesdk",
  fiqh: "https://drive.google.com/file/d/1wZjvK3Wd0_E-0yuToUlrBA16hG9WPGi1/view?usp=drivesdk",
  english: "https://drive.google.com/file/d/1vXQP0s4Td8jZHAGeSt1QwYBO7qy6gfIZ/view?usp=drivesdk",
  bangla: "https://drive.google.com/file/d/1LlK_antrvUvFa72HFsb9p1zjdZdWdZnU/view?usp=drivesdk",
  ict: "https://drive.google.com/file/d/1QwDvkCjCgA0G1qfz6mn9k-ht0jcoaNHx/view?usp=drivesdk"
};

// Safe accessor for consumers: returns '' (hide the button) for a missing subject
// or any value that is not an https Google Drive link, instead of linking junk.
(function () {
  function validDriveUrl(u) {
    return (typeof u === 'string' && /^https:\/\/drive\.google\.com\//.test(u)) ? u : '';
  }
  window.IlmDriveNote = function (subject) {
    var notes = window.ILMPATH_DRIVE_NOTES;
    if (!subject || !notes || typeof notes !== 'object') return '';
    return validDriveUrl(notes[String(subject)]);
  };
  window.IlmDriveFolder = function () { return validDriveUrl(window.ILMPATH_DRIVE_FOLDER); };
})();
