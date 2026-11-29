import type {Locale} from './types';
const text={
  en:{flowReady:'Answer field ready for Wispr Flow. Use your configured shortcut or keyboard, then check the inserted words.',manual:'Some details need manual review. Check the original account and enter only this worker’s details for this job. Leave unknowns blank.'},
  hi:{flowReady:'जवाब का खाना Wispr Flow के लिए तैयार है। अपना शॉर्टकट या कीबोर्ड इस्तेमाल करें, फिर लिखे गए शब्द जांचें।',manual:'कुछ विवरण हाथ से जांचने होंगे। मूल बात पढ़ें और इस काम के लिए केवल इसी श्रमिक का विवरण भरें। जो याद न हो उसे खाली छोड़ें।'},
  kn:{flowReady:'ಉತ್ತರದ ಜಾಗ Wispr Flow ಗೆ ಸಿದ್ಧವಾಗಿದೆ. ನಿಮ್ಮ ಶಾರ್ಟ್‌ಕಟ್ ಅಥವಾ ಕೀಬೋರ್ಡ್ ಬಳಸಿ, ನಂತರ ಬರೆದ ಮಾತುಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.',manual:'ಕೆಲವು ವಿವರಗಳನ್ನು ಕೈಯಾರೆ ಪರಿಶೀಲಿಸಬೇಕು. ಮೂಲ ಮಾತುಗಳನ್ನು ನೋಡಿ ಈ ಕೆಲಸಕ್ಕೆ ಈ ಕಾರ್ಮಿಕರ ವಿವರಗಳನ್ನು ಮಾತ್ರ ನಮೂದಿಸಿ. ನೆನಪಿಲ್ಲದ ವಿವರಗಳನ್ನು ಖಾಲಿ ಬಿಡಿ.'},
};
export const reviewCopy=(language:Locale)=>text[language];
