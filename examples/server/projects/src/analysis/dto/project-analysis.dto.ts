import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class PackagesAnalysisDto {
  @ApiProperty({
    description: 'Git 仓库地址',
    example: 'git@gitlab.gz.cvte.cn:mes-front/cmes-infrastructure.git',
  })
  @IsString()
  @IsNotEmpty({ message: 'gitUrl is required' })
  gitUrl: string;

  @ApiProperty({
    description: 'Git 分支名称',
    example: 'master',
  })
  @IsString()
  @IsNotEmpty({ message: 'branch is required' })
  branch: string;

  @ApiProperty({
    description: 'Git 访问令牌',
    example: 'glpat-xxxxxxxxxxxxxxxxxxxx',
  })
  @IsString()
  @IsNotEmpty({ message: 'accessToken is required' })
  accessToken: string;
}
