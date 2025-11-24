import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ComponentsAnalysisDto {
  @ApiProperty({
    description: '任务 ID',
    example: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
  })
  @IsString()
  @IsNotEmpty({ message: 'taskId is required' })
  taskId: string;

  @ApiProperty({
    description: '包名称',
    example: '@cvte/ctag-design-preview',
  })
  @IsString()
  @IsNotEmpty({ message: 'packageName is required' })
  packageName: string;
}
