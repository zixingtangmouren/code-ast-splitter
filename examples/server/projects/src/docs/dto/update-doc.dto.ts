import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateDocDto {
  @ApiProperty({
    description: '包名',
    example: 'package1',
  })
  @IsString()
  @IsNotEmpty({ message: 'packageName is required' })
  packageName: string;

  @ApiProperty({
    description: '组件名',
    example: 'component1',
  })
  @IsString()
  @IsNotEmpty({ message: 'componentName is required' })
  componentName: string;

  @ApiProperty({
    description: '内容',
    example: 'content',
  })
  @IsString()
  @IsNotEmpty({ message: 'content is required' })
  content: string;
}
