<?php

namespace App\Http\Requests\Api;

use App\Models\ModifierGroup;

class UpdateModifierGroupRequest extends StoreModifierGroupRequest
{
    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'max:'.ModifierGroup::MAX_NAME_LENGTH],
            ...self::sharedRules(),
        ];
    }
}
