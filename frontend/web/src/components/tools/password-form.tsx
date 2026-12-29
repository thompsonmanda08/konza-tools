'use client';

import { LockKeyhole } from 'lucide-react';
import type { FormEvent } from 'react';

import { ErrorMessage } from '@/components/tools/error-message';
import { ShortName } from '@/components/tools/short-name';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

/** Asks for the password of a locked PDF. */
export function PasswordForm({
  name,
  note,
  isWrong,
  isDisabled,
  skip,
  onSubmit,
  onSkip,
}: {
  name: string;
  /** What happens to the lock, such as "The new PDF gets the same password." */
  note: string;
  isWrong?: boolean;
  isDisabled?: boolean;
  /** Label of a button that goes on without this file. */
  skip?: string;
  onSubmit: (password: string) => void;
  onSkip?: () => void;
}) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(String(new FormData(event.currentTarget).get('password')));
  };

  return (
    <Card className="animate-rise rounded-2xl p-4">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="flex gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-field-amber">
            <LockKeyhole aria-hidden className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-medium">This PDF is locked</h2>
            <ShortName>{name}</ShortName>
            <p className="mt-1 text-sm text-gray-600">{note}</p>
          </div>
        </div>
        <Input
          // A new file starts with an empty box
          key={name}
          required
          autoComplete="off"
          className="text-base"
          isDisabled={isDisabled}
          label="Password"
          name="password"
          type="password"
        />
        {isWrong && (
          <ErrorMessage>
            That password does not open it. Try again.
          </ErrorMessage>
        )}
        <Button className="w-full" isDisabled={isDisabled} type="submit">
          Open it
        </Button>
        {skip && (
          <Button
            className="w-full"
            isDisabled={isDisabled}
            variant="outline"
            onClick={onSkip}
          >
            {skip}
          </Button>
        )}
      </form>
    </Card>
  );
}
