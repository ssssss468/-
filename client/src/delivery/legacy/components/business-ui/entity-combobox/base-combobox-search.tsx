'use client';

import { useEntityComboboxContext } from '@client/src/delivery/legacy/components/business-ui/entity-combobox/context';
import { searchInputVariants } from '@client/src/delivery/legacy/components/business-ui/entity-combobox/size-variants';
import { cn } from '@client/src/delivery/legacy/lib/utils';
import { CommandInput } from '@client/src/delivery/legacy/components/ui/command';

export type BaseComboboxSearchProps = {
  placeholder?: string;
  className?: string;
  ref?: React.Ref<HTMLInputElement>;
};

export const BaseComboboxSearch = ({
  placeholder = '搜索...',
  className,
  ref,
}: BaseComboboxSearchProps) => {
  const { searchValue, setSearchValue, size } = useEntityComboboxContext();

  return (
    <CommandInput
      ref={ref}
      autoFocus
      value={searchValue}
      onValueChange={setSearchValue}
      placeholder={placeholder}
      className={cn(searchInputVariants({ size }), className)}
    />
  );
};
