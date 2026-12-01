import React, { createContext, useContext, useState } from 'react';
import translations from '../translations';

const LanguageContext = createContext();

const productDictionary = {
  tomato: { hi: 'टमाटर', gu: 'ટામેટા' },
  tomatoes: { hi: 'टमाटर', gu: 'ટામેટા' },
  potato: { hi: 'आलू', gu: 'બટાકા' },
  potatoes: { hi: 'आलू', gu: 'બટાકા' },
  onion: { hi: 'प्याज', gu: 'ડુંગળી' },
  onions: { hi: 'प्याज', gu: 'ડુંગળી' },
  carrot: { hi: 'गाजर', gu: 'ગાજર' },
  cabbage: { hi: 'पत्तागोभी', gu: 'કોબીજ' },
  cauliflower: { hi: 'फूलगोभी', gu: 'ફ્લાવર' },
  spinach: { hi: 'पालक', gu: 'પાલક' },
  brinjal: { hi: 'बैंगन', gu: 'રીંગણ' },
  eggplant: { hi: 'बैंगन', gu: 'રીંગણ' },
  okra: { hi: 'भिंडी', gu: 'ભીંડા' },
  ladyfinger: { hi: 'भिंडी', gu: 'ભીંડા' },
  bhindi: { hi: 'भिंडी', gu: 'ભીંડા' },
  peas: { hi: 'मटर', gu: 'વટાણા' },
  garlic: { hi: 'लहसुन', gu: 'લસણ' },
  ginger: { hi: 'अदरक', gu: 'આદુ' },
  chilli: { hi: 'मिर्च', gu: 'મરચા' },
  'green chilli': { hi: 'हरी मिर्च', gu: 'લીલા મરચા' },
  coriander: { hi: 'धनिया', gu: 'કોથમીર' },
  cucumber: { hi: 'खीरा', gu: 'કાકડી' },
  capsicum: { hi: 'शिमला मिर्च', gu: 'કેપ્સિકમ' },
  lemon: { hi: 'नींबू', gu: 'લીંબુ' },
  mango: { hi: 'आम', gu: 'કેરી' },
  apple: { hi: 'सेब', gu: 'સફરજન' },
  banana: { hi: 'केला', gu: 'કેળા' },
  grapes: { hi: 'अंगूर', gu: 'દ્રાક્ષ' },
  orange: { hi: 'संतरा', gu: 'સંતરા' },
  papaya: { hi: 'पपीता', gu: 'પપૈયું' },
  watermelon: { hi: 'तरबूज', gu: 'તરબૂચ' },
  pomegranate: { hi: 'अनार', gu: 'દાડમ' },
  guava: { hi: 'अमरूद', gu: 'જામફળ' },
  strawberry: { hi: 'स्ट्रॉबेरी', gu: 'સ્ટ્રોબેરી' },
  vegetables: { hi: 'सब्ज़ियाँ', gu: 'શાકભાજી' },
  fruits: { hi: 'फल', gu: 'ફળો' },
  produce: { hi: 'उत्पाद', gu: 'ઉત્પાદન' },
  winter: { hi: 'सर्दी', gu: 'શિયાળો' },
  summer: { hi: 'गर्मी', gu: 'ઉનાળો' },
  monsoon: { hi: 'मानसून', gu: 'ચોમાસું' },
  'all season': { hi: 'पूरे साल', gu: 'આખું વર્ષ' },
};

export const LanguageProvider = ({ children }) => {
  const [lang, setLang] = useState(() => localStorage.getItem('kb_lang') || 'en');

  const changeLanguage = (newLang) => {
    setLang(newLang);
    localStorage.setItem('kb_lang', newLang);
  };

  const t = (key, vars = {}) => {
    let text = translations[lang]?.[key] || translations.en[key] || key;
    Object.keys(vars).forEach((k) => {
      text = text.replace(`{${k}}`, vars[k]);
    });
    return text;
  };

  const translateProduct = (name) => {
    if (!name || lang === 'en') return name;
    const key = name.trim().toLowerCase();
    return productDictionary[key]?.[lang] || name;
  };

  return (
    <LanguageContext.Provider
      value={{ lang, changeLanguage, t, translateProduct }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);