import { buildModel, type Model, type Snapshot } from './model';
import { parseQuestion, type Intent } from './parse';
import type { Answer } from './types';
import type { Ctx } from './answers/common';
import { briefing } from './answers/briefing';
import { performance } from './answers/performance';
import { ranking } from './answers/ranking';
import { compare, why } from './answers/why';
import { forecastAnswer } from './answers/forecast';
import { stock } from './answers/stock';
import { customerProfile, lapsed } from './answers/customers';
import { productProfile } from './answers/product';
import { timing } from './answers/timing';
import { payments } from './answers/payments';
import { pricing } from './answers/pricing';

export { buildModel, parseQuestion };
export type { Model, Snapshot, Intent, Answer };

export function answer(model: Model, question: string): Answer {
      const intent = parseQuestion(question, model);
      const ctx: Ctx = { model, intent };
      try {
            switch (intent.topic) {
                  case 'briefing': return briefing(ctx);
                  case 'forecast': return forecastAnswer(ctx);
                  case 'why': return why(ctx);
                  case 'compare': return compare(ctx);
                  case 'stock': return stock(ctx);
                  case 'lapsed': return lapsed(ctx);
                  case 'ranking': return ranking(ctx);
                  case 'timing': return timing(ctx);
                  case 'payments': return payments(ctx);
                  case 'pricing': return pricing(ctx);
                  case 'product': return productProfile(ctx);
                  case 'customer': return customerProfile(ctx);
                  default: return performance(ctx);
            }
      } catch (error) {
            return { title: 'Something went wrong', understood: [], headline: `I could not work that out: ${error instanceof Error ? error.message : 'unknown error'}.`, blocks: [], method: [], caveats: [], followups: ['What should I do now?'] };
      }
}
