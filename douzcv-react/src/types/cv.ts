/**
 * Schéma de données TypeScript pour les templates de CV
 * Adapté de Reactive Resume pour une compatibilité React native & Tailwind CSS v4
 */

export interface PersonalInfo {
  firstName: string;
  lastName: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  avatar?: string;
  summary?: string;
  website?: string;
  linkedin?: string;
  github?: string;
}

export interface ExperienceItem {
  id: string | number;
  title: string;
  company: string;
  startDate: string;
  endDate: string;
  location?: string;
  description: string;
}

export interface EducationItem {
  id: string | number;
  degree: string;
  school: string;
  startDate: string;
  endDate: string;
  location?: string;
  description?: string;
}

export interface SkillItem {
  id: string | number;
  name: string;
  level?: number | string; // 1-5, pourcentage 0-100, ou "Débutant" | "Intermédiaire" | "Avancé" | "Expert"
}

export interface LanguageItem {
  id: string | number;
  name: string;
  level?: string; // "A1" - "C2", "Courant", "Langue maternelle"
}

export interface CVTemplateProps {
  personalInfo: PersonalInfo;
  experiences: ExperienceItem[];
  education: EducationItem[];
  skills: SkillItem[];
  languages: LanguageItem[];
  primaryColor?: string; // Défaut: #2D2A6E (Indigo)
  accentColor?: string;  // Défaut: #E8A93B (Amber)
  fontFamily?: string;
  className?: string;
}
