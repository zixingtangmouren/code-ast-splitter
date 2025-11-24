import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateDocDto {
  @ApiProperty({
    description: '任务 ID',
    example: '1234567890',
  })
  @IsString()
  @IsNotEmpty({ message: 'taskId is required' })
  taskId: string;
}
