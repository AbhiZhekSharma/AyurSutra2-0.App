import { Flower2, Leaf, Sprout, Sun, CalendarDays, Wind, Scale, BookOpen } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';

export const categories = {
  FUNDAMENTALS: { en: 'Ayurveda fundamentals', hi: 'आयुर्वेद की बुनियाद', icon: BookOpen },
  DOSHAS: { en: 'Vata, Pitta and Kapha', hi: 'वात, पित्त और कफ', icon: Wind },
  PANCHAKARMA: { en: 'Panchakarma', hi: 'पंचकर्म', icon: Flower2 },
  HERBS: { en: 'Herbal encyclopedia', hi: 'औषधीय पौधों का परिचय', icon: Leaf },
  DAILY_ROUTINE: { en: 'Ahara and Dinacharya', hi: 'आहार और दिनचर्या', icon: Sun },
  SEASONS: { en: 'Ritucharya', hi: 'ऋतुचर्या', icon: CalendarDays },
  YOGA: { en: 'Yoga and Pranayama', hi: 'योग और प्राणायाम', icon: Sprout },
  MYTHS: { en: 'Myths versus facts', hi: 'मिथक और तथ्य', icon: Scale },
} as const;

export type Category = keyof typeof categories;

export type Draft = {
  category: Category;
  titleEn: string;
  titleHi: string;
  summaryEn: string;
  summaryHi: string;
  traditionEn: string;
  traditionHi: string;
  evidenceEn: string;
  evidenceHi: string;
  sources: string[];
};

export type EditorialArticle = Draft & { id: string; version: number; approvedAt: string | null };
export type ReadingState = { bookmarked: boolean; progress: number };
export type ArticleSummary = Pick<Draft, 'category' | 'titleEn' | 'titleHi' | 'summaryEn' | 'summaryHi'> &
  ReadingState & { id: string; approvedAt: string; minutesEn: number; minutesHi: number };
export type Article = ArticleSummary & Pick<Draft, 'traditionEn' | 'traditionHi' | 'evidenceEn' | 'evidenceHi' | 'sources'>;

export async function learningApi<T>(path: string, body?: unknown, method?: 'POST' | 'PUT'): Promise<T> {
  const response = await apiFetch(`/api/v1/learning/${path}`, body, method);
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export function useLearningReviewer(user: { id: string; role: string; verifiedAt: string | null } | null) {
  const { data } = useQuery({
    queryKey: ['learning-capabilities', user?.id],
    queryFn: () => learningApi<{ review: boolean }>('capabilities'),
    enabled: user?.role === 'DOCTOR' && Boolean(user.verifiedAt), retry: false, gcTime: 0,
  });
  return data?.review === true;
}
