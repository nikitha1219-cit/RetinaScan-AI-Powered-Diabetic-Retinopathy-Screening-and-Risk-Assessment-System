/* Multilingual UI (English / Hindi). Add more languages by adding a key to I18N. */
const I18N = {
  en: {},
  hi: {
    "nav.dashboard": "डैशबोर्ड", "nav.screen": "नई जाँच", "nav.patients": "मरीज़", "nav.learn": "डीआर गाइड", "nav.settings": "सेटिंग्स",
    "kpi.patients": "मरीज़", "kpi.screenings": "जाँची गई आँखें", "kpi.urgent": "तत्काल रेफ़रल", "kpi.due": "फ़ॉलो-अप बाकी",
    "dash.distribution": "डीआर ग्रेड वितरण", "dash.urgent": "ध्यान देने योग्य", "dash.recent": "हाल की जाँचें",
    "scr.patient": "मरीज़", "scr.eye": "आँख", "scr.image": "फंडस चित्र", "pat.new": "नया",
    "eye.right": "दायाँ", "eye.left": "बायाँ",
    "scr.drop": "फंडस फोटो यहाँ छोड़ें, टैप करें या फ़ोन कैमरा का उपयोग करें",
    "scr.samples": "या एक नमूना आज़माएँ:", "scr.analyze": "AI से विश्लेषण करें", "scr.empty": "परिणाम यहाँ दिखेंगे",
    "view.original": "मूल", "view.enhanced": "उन्नत", "view.overlay": "AI हीटमैप", "view.compare": "तुलना",
    "les.ma": "माइक्रोएन्यूरिज़्म", "les.hem": "रक्तस्राव", "les.ex": "हार्ड एक्सुडेट",
    "res.grade": "ICDR ग्रेड", "res.risk": "जोखिम", "res.probs": "मॉडल संभावनाएँ", "res.quality": "चित्र गुणवत्ता जाँच",
    "res.review": "डॉक्टर समीक्षा", "res.override": "ग्रेड पुष्टि / बदलें", "res.reviewer": "समीक्षक", "res.notes": "नैदानिक टिप्पणी", "res.save": "समीक्षा सहेजें",
    "act.speak": "सुनाएँ", "act.remind": "फ़ॉलो-अप रिमाइंडर", "act.share": "सारांश भेजें", "act.print": "रिपोर्ट प्रिंट करें",
    "pat.add": "मरीज़ जोड़ें", "set.engine": "विश्लेषण इंजन", "set.data": "डेटा",
    "label.0": "कोई डीआर नहीं", "label.1": "हल्का NPDR", "label.2": "मध्यम NPDR", "label.3": "गंभीर NPDR", "label.4": "प्रोलिफ़ेरेटिव डीआर",
    "ref.ROUTINE": "नियमित — 12 महीने में दोबारा जाँच", "ref.SOON": "3 महीने के भीतर नेत्र रोग विशेषज्ञ को दिखाएँ",
    "ref.URGENT": "तत्काल रेफ़रल — तुरंत नेत्र रोग विशेषज्ञ से मिलें", "ref.RETAKE": "चित्र की गुणवत्ता खराब — कृपया फिर से फ़ोटो लें",
  },
};
I18N.en = {
  "label.0": "No DR", "label.1": "Mild NPDR", "label.2": "Moderate NPDR", "label.3": "Severe NPDR", "label.4": "Proliferative DR",
  "ref.ROUTINE": "Routine — re-screen in 12 months", "ref.SOON": "Refer to ophthalmologist within 3 months",
  "ref.URGENT": "URGENT referral — see an ophthalmologist immediately", "ref.RETAKE": "Poor image quality — please retake the photo",
};

let LANG = localStorage.getItem("rs_lang") || "en";
function t(key, fallback) { return (I18N[LANG] && I18N[LANG][key]) || I18N.en[key] || fallback || key; }
function applyI18n() {
  document.documentElement.lang = LANG;
  document.querySelectorAll("[data-i18n]").forEach(el => {
    if (!el.dataset.en) el.dataset.en = el.textContent;
    el.textContent = LANG === "en" ? el.dataset.en : t(el.dataset.i18n, el.dataset.en);
  });
}
