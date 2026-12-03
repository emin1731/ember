'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { displayNameSchema, timezoneSchema, type MeResponse } from '@ember/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { accountApi } from '@/lib/api/auth';
import { meQuery } from '@/lib/api/queries';
import { applyApiError } from '@/lib/forms';
import { deviceTimeZone, timeZoneOptions } from '@/lib/timezones';

const formSchema = z.object({ displayName: displayNameSchema, timezone: timezoneSchema });

export function ProfileForm({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const zones = useMemo(() => timeZoneOptions(me.timezone), [me.timezone]);
  const device = deviceTimeZone();
  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: { displayName: me.displayName, timezone: me.timezone },
  });
  const { errors, isDirty } = form.formState;
  const timezone = useWatch({ control: form.control, name: 'timezone' });

  const save = useMutation({
    mutationFn: accountApi.updateProfile,
    onSuccess: (updated) => {
      queryClient.setQueryData(meQuery.queryKey, updated);
      form.reset({ displayName: updated.displayName, timezone: updated.timezone });
    },
    onError: (error) => applyApiError(error, form.setError, ['displayName', 'timezone']),
  });

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit((values) => save.mutate(values))}
      className="flex flex-col gap-4"
    >
      {errors.root && <Alert tone="error">{errors.root.message}</Alert>}
      {save.isSuccess && !isDirty && <Alert tone="success">Profile saved.</Alert>}
      <TextField
        label="Name"
        autoComplete="name"
        error={errors.displayName?.message}
        {...form.register('displayName')}
      />
      <SelectField
        label="Timezone"
        error={errors.timezone?.message}
        hint={
          <>
            Decides which day &quot;today&quot; is.
            {device && device !== timezone && (
              <>
                {' '}
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center text-left font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
                  onClick={() => form.setValue('timezone', device, { shouldDirty: true })}
                >
                  Use this device&apos;s timezone ({device})
                </button>
              </>
            )}
          </>
        }
        {...form.register('timezone')}
      >
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll('_', ' ')}
          </option>
        ))}
      </SelectField>
      <div>
        <Button type="submit" loading={save.isPending} disabled={!isDirty}>
          Save profile
        </Button>
      </div>
    </form>
  );
}
