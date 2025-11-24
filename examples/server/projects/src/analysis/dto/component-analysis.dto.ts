import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';

export class DocumentGenerateDto {
  @ApiProperty({
    description: '任务 ID',
    example: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx',
  })
  @IsString()
  @IsNotEmpty({ message: 'taskId is required' })
  taskId: string;

  @ApiProperty({
    description: '组件名称',
    example: 'ButtonList',
  })
  @IsString()
  @IsNotEmpty({ message: 'componentName is required' })
  componentName: string;
}
