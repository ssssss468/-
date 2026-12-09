import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@client/src/delivery/legacy/components/ui/form';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Label } from '@client/src/delivery/legacy/components/ui/label';
import {
  RadioGroup,
  RadioGroupItem,
} from '@client/src/delivery/legacy/components/ui/radio-group';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import {
  SURVEY_CONCLUSIONS,
  SURVEY_CONCLUSION_LABELS,
  type SurveyConclusion,
  type SurveySubmitRequest,
} from '@shared/delivery-source/api.interface';
import { submitSurvey } from '../../api';
import { useTicketAction } from '../../hooks';
import { optionalNumber, optionalText } from '../../utils';

const surveySchema = z.object({
  conclusion: z.string().min(1, '请选择勘察结论'),
  surveyReport: z.string().min(1, '请填写勘察报告'),
  quoteAmount: z
    .string()
    .refine(
      (value) =>
        value.trim() === '' ||
        (Number.isFinite(Number(value)) && Number(value) >= 0),
      '请输入有效报价金额',
    )
    .optional(),
  difficulty: z.string().optional(),
  riskNote: z.string().optional(),
});

type SurveyInput = z.input<typeof surveySchema>;
type SurveyValues = z.output<typeof surveySchema>;

interface SurveyFormProps {
  ticketId: string;
  staffId: string;
  onDone: () => void;
}

export const SurveyForm = ({
  ticketId,
  staffId,
  onDone,
}: SurveyFormProps) => {
  const form = useForm<SurveyInput, unknown, SurveyValues>({
    resolver: zodResolver(surveySchema),
    defaultValues: {
      conclusion: '',
      surveyReport: '',
      quoteAmount: '',
      difficulty: '',
      riskNote: '',
    },
  });
  const mutation = useTicketAction<SurveySubmitRequest>(
    ticketId,
    submitSurvey,
    staffId,
    '勘察结果已提交',
    onDone,
  );

  const onSubmit: SubmitHandler<SurveyValues> = (data) => {
    const conclusion = SURVEY_CONCLUSIONS.find(
      (item: SurveyConclusion) => item === data.conclusion,
    );
    if (!conclusion) return;
    const body: SurveySubmitRequest = {
      conclusion,
      surveyReport: data.surveyReport.trim(),
      quoteAmount: optionalNumber(data.quoteAmount),
      difficulty: optionalText(data.difficulty),
      riskNote: optionalText(data.riskNote),
    };
    mutation.mutate(body);
  };

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-4"
      >
        <FormField
          control={form.control}
          name="conclusion"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                勘察结论
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <FormControl>
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  className="gap-3"
                >
                  {SURVEY_CONCLUSIONS.map((item: SurveyConclusion) => (
                    <div key={item} className="flex items-center gap-2">
                      <RadioGroupItem
                        value={item}
                        id={`survey-conclusion-${item}`}
                      />
                      <Label htmlFor={`survey-conclusion-${item}`}>
                        {SURVEY_CONCLUSION_LABELS[item]}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="surveyReport"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                勘察报告
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </FormLabel>
              <FormControl>
                <Textarea
                  placeholder="描述现场条件、施工方案与结论依据"
                  rows={4}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="quoteAmount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>报价金额（元）</FormLabel>
              <FormControl>
                <Input
                  inputMode="decimal"
                  placeholder="如：8600"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="difficulty"
          render={({ field }) => (
            <FormItem>
              <FormLabel>施工难度</FormLabel>
              <FormControl>
                <Input placeholder="如：中等" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="riskNote"
          render={({ field }) => (
            <FormItem>
              <FormLabel>风险说明</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="可填写现场风险与前置条件"
                  rows={3}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          type="submit"
          className="w-full"
          disabled={mutation.isPending}
        >
          {mutation.isPending ? '提交中' : '提交勘察结果'}
        </Button>
      </form>
    </Form>
  );
};
