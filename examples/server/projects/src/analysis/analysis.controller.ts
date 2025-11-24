import { Body, Controller, Post } from '@nestjs/common';
import { PackagesAnalysisDto } from './dto/project-analysis.dto';
import { ComponentsAnalysisDto } from './dto/package-analysis.dto';
import { DocumentGenerateDto } from './dto/component-analysis.dto';
import { AnalysisService } from './analysis.service';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('分析')
@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Post('packages')
  @ApiOperation({ summary: '包分析:分析项目中所有可发布的包' })
  @ApiBody({ type: PackagesAnalysisDto })
  @ApiResponse({ status: 200, description: '返回任务ID' })
  packagesAnalysis(@Body() packagesAnalysisDto: PackagesAnalysisDto) {
    const taskId = this.analysisService.packagesAnalysis(packagesAnalysisDto);
    return { taskId };
  }

  @Post('components')
  @ApiOperation({ summary: '组件分析:分析包中的组件及其相关文件' })
  @ApiBody({ type: ComponentsAnalysisDto })
  @ApiResponse({ status: 200, description: '组件分析成功' })
  componentsAnalysis(@Body() componentsAnalysisDto: ComponentsAnalysisDto) {
    this.analysisService.componentsAnalysis(componentsAnalysisDto);
    return { success: true };
  }

  @Post('document')
  @ApiOperation({ summary: '文档生成:为指定组件生成文档' })
  @ApiBody({ type: DocumentGenerateDto })
  @ApiResponse({ status: 200, description: '文档生成成功' })
  documentGenerate(@Body() documentGenerateDto: DocumentGenerateDto) {
    this.analysisService.documentGenerate(documentGenerateDto);
    return { success: true };
  }
}
