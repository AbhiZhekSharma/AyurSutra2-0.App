export const names: Record<string,[string,string]> = {
  CONDITION_CARE:['Clinician-directed condition reminder','चिकित्सक द्वारा निर्धारित स्वास्थ्य अनुस्मारक'],
  ACTIVITY:['Assigned activity','निर्धारित गतिविधि'], YOGA:['Yoga','योग'], VYAYAM:['Vyayam','व्यायाम'], PRANAYAMA:['Pranayama','प्राणायाम'],
  AHARA:['Dietary instructions','आहार निर्देश'], VIHARA:['Lifestyle instructions','विहार निर्देश'], DINACHARYA:['Daily routine','दिनचर्या'],
  HYDRATION:['Hydration','जल सेवन'], MORNING:['Morning greeting','सुबह का अभिवादन'], EVENING:['Evening message','संध्या संदेश'],
  CHECK_IN:['Wellness check-in','कुशलक्षेम'], MEDICATION:['Medication','दवा'], THERAPY:['Therapy session','चिकित्सा सत्र'],
  PREPARATION:['Preparation','तैयारी'], RECOVERY:['Recovery','स्वास्थ्य लाभ'], FOLLOW_UP:['Consultation','परामर्श'], REPORT:['Clinical record','चिकित्सा रिकॉर्ड']
};
export const careLabel = (kind:string, hi:boolean) => names[kind]?.[hi?1:0] ?? kind;
