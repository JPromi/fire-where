import { IconSymbolName } from "@/components/ui/IconSymbol";
import { Colors } from "@/constants/Colors";
import { AlarmCategoryEnum } from "@/enums/AlarmCategoryEnum";
import { ColorSchemeName } from "react-native";

export class OperationVariablesService {
  static getOperationTypeColor(alarmCategory: AlarmCategoryEnum, colorScheme: ColorSchemeName | null): string {
    colorScheme = colorScheme || 'light';

    switch (alarmCategory) {
      case AlarmCategoryEnum.FIRE:
        return Colors[colorScheme].opFire;
      case AlarmCategoryEnum.TECHNICAL:
        return Colors[colorScheme].opTechnical;
      case AlarmCategoryEnum.CHEMICAL:
        return Colors[colorScheme].opChemical;
      case AlarmCategoryEnum.SUPPORT:
        return Colors[colorScheme].opSupport;
      default:
        return Colors[colorScheme].opOther;
    }
  }

  static getOperationTypeTextColor(alarmCategory: AlarmCategoryEnum, colorScheme: ColorSchemeName | null): string {
    colorScheme = colorScheme || 'light';
    
    switch (alarmCategory) {
      case AlarmCategoryEnum.FIRE:
        return Colors[colorScheme].opFireText;
      case AlarmCategoryEnum.TECHNICAL:
        return Colors[colorScheme].opTechnicalText;
      case AlarmCategoryEnum.CHEMICAL:
        return Colors[colorScheme].opChemicalText;
      case AlarmCategoryEnum.SUPPORT:
        return Colors[colorScheme].opSupportText;
      default:
        return Colors[colorScheme].opOtherText;
    }
  }

  static getOperationTypeIcon(alarmCategory: AlarmCategoryEnum): IconSymbolName {
    
    switch (alarmCategory) {
      case AlarmCategoryEnum.FIRE:
        return 'flame.fill';
      case AlarmCategoryEnum.TECHNICAL:
        return 'wrench.fill';
      case AlarmCategoryEnum.CHEMICAL:
        return 'flask.fill';
      case AlarmCategoryEnum.SUPPORT:
        return 'hand.raised.fill';
      case AlarmCategoryEnum.OTHER:
        return 'ellipsis.circle.fill';
      default:
        return 'questionmark.circle.fill';
    }
  }
}