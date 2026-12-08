import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class UpdateSysParamDto {
  @IsString()
  @IsNotEmpty({ message: '参数值不能为空' })
  @MaxLength(255)
  paramValue!: string;
}
